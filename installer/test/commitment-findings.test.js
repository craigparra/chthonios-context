import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { key, readExample } from './memory-profile.js';
import { validateCommitments } from './commitment-profile.js';
import { inclusionAt, withInclusion } from './commitment-inclusion.js';
import { reviewAt, acceptanceAt, annualAt, sufficient } from './commitment-findings.js';

const file = name => new URL('../../commitment/examples/' + name, import.meta.url);
const march = '2027-03-31T00:00:00Z';
const june = '2027-06-30T00:00:00Z';
const friday = '2027-01-08T12:00:00Z';
const address = ({ apiVersion, kind, metadata: { namespace, name } }) => key({ apiVersion, kind, namespace, name });
const named = (docs, name) => docs.find(d => d.metadata.name === name);
const id = (docs, name) => address(named(docs, name));
const duty = (docs, name) => named(docs, name).spec.dcterms.identifier;
const read = name => JSON.parse(readFileSync(file(name + '.json')));

function fixture(privateGraph = true) {
  const inputs = ['orders', 'handover', 'custody', 'inclusion', 'exception', 'review'];
  if (privateGraph) inputs.push('challenge');
  const docs = readExample(inputs.map(name => file(name + '.yaml')));
  const facts = read('custody');
  for (const data of ['orders', 'history', 'review'].map(read)) {
    for (const [section, entries] of Object.entries(data)) {
      facts[section] ??= {};
      for (const [k, v] of Object.entries(entries)) {
        assert(!Object.hasOwn(facts[section], k));
        facts[section][k] = v;
      }
    }
  }
  if (!privateGraph) {
    const present = new Set(docs.map(address));
    for (const section of ['records', 'bindings', 'pins', 'owners', 'mandates', 'unitRoles']) {
      for (const k of Object.keys(facts[section])) if (!present.has(k)) delete facts[section][k];
    }
    delete facts.reconsideration;
  }
  return { docs, facts };
}

// A separate current service response, independent of graph contents and historical grants.
function grants(docs, name = 'placement') {
  const scope = duty(docs, name);
  const reader = id(docs, 'overseer');
  return { now: june, reader, purpose: 'review',
    read: { actor: reader, purpose: 'review', scopes: [scope], keys: new Set(docs.map(address)) },
    handle: { actor: id(docs, 'archive'), operation: 'repair', scopes: [scope],
      from: friday, until: '2027-07-01T00:00:00Z' } };
}

function placement(input, valid = march, cutoff = june, permissions = grants(input.docs)) {
  return reviewAt(validateCommitments(input.docs, input.facts), duty(input.docs, 'placement'), valid, cutoff, permissions);
}

test('three outcomes of reconsideration', () => {
  const input = fixture();
  const then = placement(input, march, march);
  assert.equal(then.history.state, 'discharged');
  const invalidated = placement(input);
  assert.deepEqual(invalidated.history.holders.performance, []);
  const plan = reviewAt(validateCommitments(input.docs, input.facts), duty(input.docs, 'plan'),
    march, june, grants(input.docs, 'plan'));
  assert.deepEqual(plan.history.holders.performance, ['programme-office']);
  const { docs, facts } = input;
  assert.deepEqual(plan.history.periods, [duty(docs, 'office-plan')]);
  const correction = named(docs, 'placement-correction').spec.commitment;
  correction.effectType.name = 'reopen';
  correction.effectiveFrom = named(docs, 'placement-ruling').spec.commitment.decidedAt;
  facts.reconsideration.outcome = 'reopen';
  const reopened = placement(input);
  assert.equal(placement(input, june).history.state, 'open');
  const remedy = fixture();
  remedy.facts.reconsideration.outcome = 'remedy';
  remedy.docs = remedy.docs.filter(d => !d.metadata.name.startsWith('placement-correction'));
  const remedied = placement(remedy);
  assert.deepEqual([reopened, invalidated, remedied].map(r => r.history.state), ['discharged', 'open', 'discharged']);
  const remedial = duty(remedy.docs, 'replace-record');
  assert.notEqual(remedial, duty(docs, 'placement'));
  assert.equal(reviewAt(validateCommitments(remedy.docs, remedy.facts), remedial, june, june,
    grants(remedy.docs, 'replace-record')).history.state, 'open');
});

test('invalidation cannot establish an alternative duty when its pin is absent', () => {
  const { docs, facts } = fixture();
  delete facts.reconsideration.remedy;
  const view = reviewAt(validateCommitments(docs, facts), duty(docs, 'replace-record'), june, june,
    grants(docs, 'replace-record'));
  assert.equal(view.history.state, 'unestablished');
});

test('even an affirmative remedy ruling requires the exact remedial duty pin', () => {
  const { docs, facts } = fixture();
  facts.reconsideration.outcome = 'remedy';
  const exact = facts.reconsideration.remedy;
  for (const pin of [facts.pins[id(docs, 'placement')], { ...exact, revision: '2' }, undefined]) {
    facts.reconsideration.remedy = pin;
    const view = reviewAt(validateCommitments(docs, facts), duty(docs, 'replace-record'), june, june,
      grants(docs, 'replace-record'));
    assert.equal(view.history.state, 'unestablished');
  }
});

test('private disagreement', () => {
  const input = fixture();
  const claim = structuredClone(named(input.docs, 'transfer-placement'));
  const contested = placement(input, march, '2027-06-05T00:00:00Z');
  assert.equal(contested.conflict, true);
  assert.equal(contested.findings.length, 2);
  assert.equal(contested.history.state, 'discharged');
  const settled = placement(input);
  assert.equal(settled.conflict, false);
  assert.equal(settled.findings.length, 2);
  const publicOnly = fixture(false);
  const restricted = grants(publicOnly.docs);
  const withPrivate = placement(input, march, june, restricted);
  const withoutPrivate = placement(publicOnly, march, june, restricted);
  assert.deepEqual(withPrivate, withoutPrivate);
  assert.equal(withPrivate.findings.length, 1);
  input.facts.reconsideration.findings.reverse();
  assert.deepEqual(placement(input), settled);
  input.docs.reverse();
  assert.deepEqual(placement(input), settled);
  assert.deepEqual(named(input.docs, 'transfer-placement'), claim);
});

test('a hidden graph, link or decision input cannot decide a public history', () => {
  const input = fixture();
  const publicOnly = fixture(false);
  const expected = placement(publicOnly);
  const permissions = grants(input.docs);
  permissions.read.keys.delete(id(input.docs, 'sealed-review'));
  assert.deepEqual(placement(input, march, june, permissions), expected);
  for (const blocked of ['challenge-link', 'placement-ruling-act', 'review-mandate']) {
    const restricted = grants(input.docs);
    restricted.read.keys.delete(id(input.docs, blocked));
    assert.equal(placement(input, march, june, restricted).history.state, 'discharged');
  }
  const limited = grants(input.docs);
  limited.read.keys.delete(id(input.docs, 'transfer-placement'));
  const gap = placement(input, march, june, limited);
  assert(gap.history.exceptions.includes('insufficient'));
  assert(!JSON.stringify(gap).includes('transfer-placement'));
  for (const patch of [{ reader: 'another' }, { purpose: 'publish' }, { read: grants(input.docs, 'plan').read }]) {
    const view = placement(input, march, june, { ...grants(input.docs), ...patch });
    assert.equal(view.history.state, 'unestablished');
    assert.deepEqual(view.findings, []);
  }
});

test('failed integrity reassessment preserves the earlier check, retention and authorised handler', () => {
  const { docs, facts } = fixture();
  const p = validateCommitments(docs, facts);
  const { duty: retained, undertaking } = facts.memberships[0];
  const replay = withInclusion(p, inclusionAt(p, retained, undertaking, june, { kind: 'statements' }));
  const current = grants(docs, 'retained-a');
  const review = () => reviewAt(replay, retained, june, june, current);
  assert.deepEqual(review().findings.map(f => f.outcome), ['satisfied', 'unsatisfied']);
  assert.equal(review().conflict, false);
  assert.equal(review().history.state, 'open');
  assert.deepEqual(review().history.holders.performance, ['archive']);
  assert.equal(review().handler, id(docs, 'archive'));
  current.handle.operation = 'read';
  assert.equal(review().handler, null);
  current.handle.operation = 'repair';
  current.handle.scopes = [];
  assert.equal(review().handler, null);
  current.handle.scopes = [retained];
  current.now = current.handle.until;
  const view = review();
  assert.equal(view.handler, null);
  assert.deepEqual(view.history.holders.accountability, ['commission']);
});

test('deadline, cure and sufficiency', () => {
  const { docs, facts } = fixture();
  const check = (valid, cutoff) => annualAt(validateCommitments(docs, facts), valid, cutoff);
  const jan = '2027-01-01T10:00:00Z';
  assert.equal(check(jan, jan).status, 'insufficient');
  const immediate = check(jan, march).status;
  facts.annual.graceDays = 7;
  const gracePending = check('2027-03-02T00:00:00Z', march).status;
  assert.equal(check('2027-03-08T00:00:00Z', march).status, 'breach');
  const proof = facts.annual.omission;
  delete facts.annual.omission;
  const unknown = check(march, march).status;
  assert.deepEqual([immediate, gracePending, unknown], ['breach', 'pending', 'insufficient']);
  facts.annual.omission = proof;
  for (const [condition, day] of [['performance', 12], ['verification', 13], ['decision', 14]]) {
    facts.annual.condition = condition;
    const at = day => check('2027-03-' + day + 'T00:00:00Z', march);
    assert.equal(at(day - 1).state, 'open');
    assert.equal(at(day).state, 'discharged');
    assert.deepEqual(at(day).effects, ['breach', 'cure', 'discharge']);
  }
  const p = validateCommitments(docs, facts);
  for (const mode of ['joint', 'independent', 'alternative']) {
    const [a, b] = facts.copies.complete;
    assert.equal(sufficient(p, mode, [{ ...a, actor: facts.pins[id(docs, 'auditor')] }]), false);
    assert.equal(sufficient(p, mode, [a]), mode === 'alternative');
    assert.equal(sufficient(p, mode, [a, a]), mode === 'alternative');
    assert.equal(sufficient(p, mode, [a, b]), mode !== 'joint');
    assert.equal(sufficient(p, mode, facts.copies.parts), mode === 'joint');
  }
});

test('the Monday acceptance has two perspectives', () => {
  const { docs, facts } = fixture();
  const p = validateCommitments(docs, facts);
  const access = grants(docs, 'acceptance-review');
  const readAt = cutoff => acceptanceAt(p, cutoff, access);
  const monday = readAt('2027-01-04T12:00:00Z');
  assert.equal(monday.eligible, false);
  assert.deepEqual(monday.perspectives, []);
  assert.equal(monday.commission, null);
  const tuesday = readAt('2027-01-05T12:00:00Z');
  assert.equal(tuesday.eligible, true);
  assert.equal(tuesday.commission, null);
  assert.deepEqual(tuesday.perspectives, []);
  const before = readAt('2027-01-06T12:00:00Z');
  const { acceptanceIds, policyEntries, perspectives, commission } = readAt(friday);
  assert.equal(new Set(acceptanceIds).size, 1);
  assert.equal(policyEntries.length, 1);
  assert.equal(perspectives.length, 2);
  assert.deepEqual(policyEntries, before.policyEntries);
  assert.equal(policyEntries[0].author, id(docs, 'policy-recorder'));
  assert.equal(policyEntries[0].formed, '2027-01-06T10:00:00Z');
  assert.equal(commission.trigger, id(docs, 'bounded-commission'));
  assert.equal(commission.subject, id(docs, 'secretariat-acceptance'));
  assert.equal(commission.result, 'satisfied');
  assert.equal(reviewAt(p, duty(docs, 'plan'), friday, friday, grants(docs, 'plan')).history.state, 'open');
  facts.comparison.independent = true;
  assert.equal(acceptanceAt(validateCommitments(docs, facts), friday, access).commission.result, 'pending');
  access.read.keys.delete(id(docs, 'secretariat-acceptance'));
  assert.deepEqual(readAt(friday), { gap: 'unresolved' });
});

test('a ruling requires its recorded terms, exact prior effect, scope and live mandate at the act', () => {
  const input = fixture();
  const { facts, docs } = input;
  const mandate = facts.mandates[id(docs, 'review-mandate')][0];
  const change = named(docs, 'placement-ruling').spec.commitment;
  mandate.until = change.decidedAt;
  assert.throws(() => placement(input), /no mandate authority/);
  mandate.until = '2027-06-11T00:00:00Z';
  assert.equal(placement(input).history.state, 'open');
  mandate.scopes.push('another scope');
  const scope = change.authorisedScope;
  change.authorisedScope = 'another scope';
  assert.equal(placement(input).history.state, 'discharged');
  change.authorisedScope = scope;
  const prior = facts.reconsideration.prior;
  facts.reconsideration.prior = facts.pins[id(docs, 'secretariat-end')];
  assert.equal(placement(input).history.state, 'discharged');
  facts.reconsideration.prior = prior;
  delete facts.reconsideration.outcome;
  const unresolved = placement(input);
  assert.equal(unresolved.history.state, 'discharged');
  assert.equal(unresolved.conflict, true);
});

test('incomplete or late evidence never supplies an earlier discharge', () => {
  const { docs, facts } = fixture();
  const read = () => annualAt(validateCommitments(docs, facts), march, march);
  facts.annual.condition = 'decision';
  facts.records[id(docs, 'audit-mandate')].recordedAt = june;
  assert.equal(read().state, 'open');
  facts.annual.graceDays = 7;
  delete facts.annual.notice;
  assert.equal(read().status, 'insufficient');
  facts.annual.graceDays = 0;
  delete facts.annual.decision;
  assert.equal(read().state, 'open');
});

test('an independent interpretation never substitutes for an assessment', () => {
  const { docs, facts } = fixture();
  const access = grants(docs, 'acceptance-review');
  const read = () => acceptanceAt(validateCommitments(docs, facts), friday, access);
  const activity = name => key(named(docs, name).spec.prov.wasGeneratedBy);
  assert.equal(activity('entry-sufficient'), activity('accept-entry'));
  assert.notEqual(id(docs, 'entry-sufficient'), id(docs, 'accept-entry'));
  assert.equal(facts.comparison.notification, 'lost');
  assert.equal(new Set(facts.comparison.publications.map(p => p.worker)).size, 2);
  access.read.keys.delete(id(docs, 'entry-sufficient'));
  assert.equal(read().commission.result, 'pending');
  facts.comparison.publications[1].source.revision = '2';
  assert.throws(read, /wrong revision/);
});

test('an inaccessible remediation key and an absent one return the same view', () => {
  const input = fixture();
  const publicOnly = fixture(false);
  const remedy = duty(input.docs, 'replace-record');
  const access = grants(publicOnly.docs);
  access.read.scopes = [remedy];
  const view = ({ docs, facts }) => reviewAt(validateCommitments(docs, facts), remedy, june, june, access);
  assert.deepEqual(view(input), view(publicOnly));
});

test('historical access cannot bypass an expired current read grant', () => {
  const input = fixture();
  const access = grants(input.docs);
  access.read.until = june;
  assert.deepEqual(placement(input, march, march, access),
    { history: { state: 'unestablished' }, findings: [], conflict: false, handler: null });
});

test('integrity review uses either accessible inclusion and never discloses the hidden source', () => {
  const { docs, facts } = fixture();
  const p = validateCommitments(docs, facts);
  const { duty: retained, undertaking } = facts.memberships[0];
  const proof = source => inclusionAt(p, retained, undertaking, june, source);
  const batch = proof({ kind: 'manifest', manifest: readFileSync(file('manifest.json')) });
  const direct = proof({ kind: 'statements' });
  const permissions = grants(docs, 'retained-a');
  const review = profile => reviewAt(profile, retained, june, june, permissions);
  const directView = review(withInclusion(p, direct));
  const combined = withInclusion(withInclusion(p, direct), batch);
  assert.deepEqual(review(combined), directView);
  assert.deepEqual(review(withInclusion(p, batch)), review(p));
  permissions.read.keys.add(facts.manifest.sha256);
  permissions.read.keys.delete(id(docs, 'first-inclusion'));
  const view = review(withInclusion(p, batch));
  assert.equal(view.history.state, 'open');
  assert.deepEqual(view.findings, directView.findings);
  assert.equal(view.handler, id(docs, 'archive'));
  assert(view.history.evidence.includes(facts.manifest.sha256));
  assert(!view.history.evidence.includes(id(docs, 'first-inclusion')));
  assert.deepEqual(review(combined), view);
  permissions.read.keys.delete(facts.manifest.sha256);
  assert.deepEqual(review(combined), review(p));
});

for (const missing of ['audit-mandate', 'performed', 'notice']) {
  test('missing ' + missing + ' cannot establish annual discharge', () => {
    const { docs, facts } = fixture();
    facts.annual.condition = 'decision';
    facts.annual.graceDays = 7;
    delete facts.records[id(docs, missing)];
    const result = annualAt(validateCommitments(docs, facts), march, march);
    assert.equal(result.state, 'open');
    if (missing !== 'audit-mandate') assert.equal(result.status, 'insufficient');
  });
}

test('annual disposition requires a visible decision actor', () => {
  const { docs, facts } = fixture();
  facts.annual.condition = 'decision';
  facts.records[id(docs, 'overseer')] = { graph: facts.records[id(docs, 'annual')].graph, recordedAt: june };
  const p = validateCommitments(docs, facts);
  assert.equal(annualAt(p, march, march).state, 'open');
  assert.equal(annualAt(p, march, june).state, 'discharged');
});

test('the January omission cannot prove nonperformance through the March grace period', () => {
  const { docs, facts } = fixture();
  facts.annual.graceDays = 7;
  const expiry = '2027-03-08T00:00:00Z';
  const proof = facts.records[id(docs, 'performed')];
  const read = cutoff => annualAt(validateCommitments(docs, facts), expiry, cutoff);
  for (const when of ['2027-03-05T00:00:00Z', expiry]) {
    proof.occurredAt = named(docs, 'performed').spec.prov.endedAtTime = when;
    assert.deepEqual(read(expiry), { state: 'open', status: 'insufficient', effects: [] });
    assert.deepEqual(read(march), { state: 'discharged', status: 'timely', effects: ['discharge'] });
  }
  proof.occurredAt = named(docs, 'performed').spec.prov.endedAtTime = proof.recordedAt;
  assert.equal(read(march).status, 'breach');
  proof.firstPerformanceOf = duty(docs, 'placement');
  assert.equal(read(march).status, 'insufficient');
  delete proof.firstPerformanceOf;
  assert.equal(read(march).status, 'insufficient');
});
