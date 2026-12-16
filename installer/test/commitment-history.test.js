import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { key, readExample } from './memory-profile.js';
import { coverageKey, validateCommitments } from './commitment-profile.js';
import { historyAt } from './commitment-history.js';

const examples = new URL('../../commitment/examples/', import.meta.url);
const noon = '2027-01-08T12:00:00Z';
const entered = '2027-01-11T09:00:00Z';

function fixture() {
  const docs = readExample(['orders.yaml', 'handover.yaml'].map(name => new URL(name, examples)));
  const read = name => JSON.parse(readFileSync(new URL(name, examples), 'utf8'));
  const facts = read('orders.json');
  for (const [section, entries] of Object.entries(read('history.json'))) {
    facts[section] ??= {};
    for (const [address, value] of Object.entries(entries)) {
      assert(!Object.hasOwn(facts[section], address), `duplicate input fact ${section}/${address}`);
      facts[section][address] = value;
    }
  }
  return { docs, facts };
}

const named = (docs, name) => docs.find(doc => doc.metadata.name === name);
const logicalKey = (docs, name) => named(docs, name).spec.dcterms.identifier;
const ref = ({ apiVersion, kind, metadata: { namespace, name } }) => ({ apiVersion, kind, namespace, name });
const readHistory = ({ docs, facts }, valid, recorded, duty = 'plan') =>
  historyAt(validateCommitments(docs, facts), logicalKey(docs, duty), valid, recorded);

test('Friday noon as recorded on two Mondays', () => {
  const input = fixture();
  const before = readHistory(input, '2027-01-08T11:59:59Z', entered);
  const atNoon = readHistory(input, noon, entered);
  assert.deepEqual(before.holders.performance, ['secretariat']);
  assert.deepEqual(atNoon.holders.performance, ['programme-office']);
  assert.equal(atNoon.state, 'open');
  assert.deepEqual(readHistory(input, '2027-01-08T22:00:00+10:00', entered), atNoon);
  for (const cutoff of ['2027-01-04T23:59:59Z', '2027-01-11T08:59:59Z']) {
    assert.deepEqual(readHistory(input, noon, cutoff).holders.performance, ['secretariat']);
  }
  assert.throws(() => readHistory(input, noon.slice(0, -1), entered), /valid time/);
  assert.throws(() => readHistory(input, noon, entered.slice(0, -1)), /record cutoff/);
  named(input.docs, 'office-start').spec.commitment.effectiveUntil = '2027-01-08T11:59:59Z';
  assert.throws(() => readHistory(input, noon, entered), /effect interval/);
});

const issuer = 'urn:example:orders';
const concept = name => ({ apiVersion: 'skos.chthonios.org/v1', kind: 'Concept', namespace: 'commitment', name });
const byId = (input, name) => key(ref(named(input.docs, name)));
const recorded = (input, name) => input.facts.records[byId(input, name)];
const pin = (input, name) => input.facts.pins[byId(input, name)];

function cloneRecord(input, template, name, changedAt) {
  const old = named(input.docs, template);
  const doc = structuredClone(old);
  doc.metadata.name = name;
  doc.spec.dcterms.identifier = name;
  input.docs.push(doc);
  const address = key(ref(doc));
  input.facts.bindings[address] = input.facts.pins[address] = { identity: [issuer, name], ref: ref(doc), revision: '1' };
  input.facts.records[address] = { ...structuredClone(recorded(input, template)), recordedAt: changedAt };
  return doc;
}

function addLink(input, subject, property, object, name = subject + '-' + property) {
  const link = structuredClone(named(input.docs, 'plan-office'));
  const status = structuredClone(named(input.docs, 'plan-office-status'));
  link.metadata.name = name;
  Object.assign(link.spec, {
    subject: ref(named(input.docs, subject)),
    predicate: { ...link.spec.predicate, name: property },
    object: ref(named(input.docs, object)),
  });
  status.metadata.name = name + '-status';
  status.spec.subject = ref(link);
  input.facts.pins[key(ref(link))] = pin(input, object);
  input.docs.push(link, status);
}

function changedDecision(input, name, type, actor, time, entry, subjects) {
  const decision = cloneRecord(input, 'orders-transfer', name, entry);
  const activity = cloneRecord(input, 'orders-transfer-act', name + '-act', entry);
  decision.spec.commitment.decisionType = concept(type);
  decision.spec.commitment.decidedAt = time;
  if (type === 'adjudication') {
    decision.spec.commitment.authorisedScope = named(input.docs, 'place-record').spec.commitment.applicability;
  }
  decision.spec.prov.wasGeneratedBy = ref(activity);
  activity.spec.prov.endedAtTime = time;
  activity.spec.prov.wasAssociatedWith = ref(named(input.docs, actor));
  Object.assign(recorded(input, name + '-act'), { occurredAt: time, actor: activity.spec.prov.wasAssociatedWith });
  addLink(input, name, 'actor', actor);
  addLink(input, name, 'authorityBasis', 'orders-handover-mandate');
  for (const [index, subject] of subjects.entries()) addLink(input, name, 'addresses', subject, name + '-subject-' + index);
  input.facts.mandates[byId(input, 'orders-handover-mandate')].push({
    actor: activity.spec.prov.wasAssociatedWith,
    types: [type], scopes: [decision.spec.commitment.authorisedScope],
    subjects: subjects.map(subject => ref(named(input.docs, subject))),
    from: '2027-01-04T00:00:00Z',
  });
}

function addCoverage(input, name, undertaking, capacity, basis, entry) {
  const coverage = cloneRecord(input, 'office-plan', name, entry);
  const logical = coverageKey(logicalKey(input.docs, 'plan'), pin(input, undertaking).identity,
    capacity, pin(input, basis).identity);
  coverage.spec.dcterms.identifier = logical;
  coverage.spec.commitment.attachmentKey = logical;
  coverage.spec.commitment.responsibility = concept(capacity);
  addLink(input, name, 'covers', 'plan');
  addLink(input, name, 'undertaking', undertaking);
  addLink(input, name, 'attachmentBasis', basis);
}

function addEffect(input, { name, type, target, time, entry, support, decision, older,
  rule = 'check-plan' }) {
  const effect = cloneRecord(input, 'office-start', name, entry);
  Object.assign(effect.spec.commitment, {
    effectType: concept(type), effectiveFrom: time, targetKey: logicalKey(input.docs, target),
  });
  addLink(input, name, 'affects', target);
  addLink(input, name, 'appliesRule', rule);
  for (const [index, source] of support.entries()) addLink(input, name, 'supportedBy', source, name + '-support-' + index);
  if (decision) addLink(input, name, 'followsDecision', decision);
  if (older) addLink(input, name, 'revisesEffect', older);
  return effect;
}

const returnAt = '2027-01-13T12:00:00Z';

function withReturn() {
  const input = fixture();
  const decision = 'orders-return';
  const evidence = 'return-instrument';
  changedDecision(input, decision, 'transfer', 'overseer',
    '2027-01-13T11:00:00Z', returnAt, ['orders-source']);
  addCoverage(input, 'secretariat-return', 'secretariat-undertaking', 'performance', decision, returnAt);
  addLink(input, 'secretariat-return', 'previousCoverage', 'secretariat-plan');
  cloneRecord(input, 'transfer-instrument', evidence, returnAt);
  input.facts.transferTerms[byId(input, evidence)] = {
    decision: pin(input, decision), outgoing: pin(input, 'office-plan'),
    incoming: pin(input, 'secretariat-return'), effectiveAt: returnAt,
  };
  const support = [evidence, 'secretariat-acceptance'];
  addEffect(input, { name: 'office-end', type: 'detach', target: 'office-plan',
    time: returnAt, entry: returnAt, support, decision });
  addEffect(input, { name: 'secretariat-restart', type: 'attach', target: 'secretariat-return',
    time: returnAt, entry: returnAt, support, decision });
  return input;
}

test('a return creates a new period', () => {
  const input = withReturn();
  const first = readHistory(input, '2027-01-08T11:59:59Z', returnAt);
  const gap = readHistory(input, '2027-01-13T11:59:59Z', returnAt);
  const returned = readHistory(input, returnAt, returnAt);
  assert.notEqual(first.periods[0], returned.periods[0]);
  assert.deepEqual(returned.holders.performance, ['secretariat']);
  assert.deepEqual(gap.holders.performance, ['programme-office']);
  assert.equal(returned.periods.length, 1);
  assert.deepEqual(readHistory({ ...input, docs: [...input.docs].reverse() }, returnAt, returnAt), returned);
});

test('a prior coverage reference must match the duty and undertaking and precede the return', () => {
  const input = withReturn();
  const previous = named(input.docs, 'secretariat-return-previousCoverage');
  previous.spec.object = ref(named(input.docs, 'office-plan'));
  input.facts.pins[key(ref(previous))] = pin(input, 'office-plan');
  assert.throws(() => readHistory(input, returnAt, returnAt), /previous coverage has a different undertaking/);

  const backwards = withReturn();
  const basis = named(backwards.docs, 'secretariat-plan');
  addLink(backwards, basis.metadata.name, 'previousCoverage', 'secretariat-return');
  assert.throws(() => readHistory(backwards, returnAt, returnAt), /earlier attachment basis/);

  const wrongDuty = withReturn();
  const covers = named(wrongDuty.docs, 'plan-secretariat');
  covers.spec.object = ref(named(wrongDuty.docs, 'placement'));
  wrongDuty.facts.pins[key(ref(covers))] = pin(wrongDuty, 'placement');
  const coverage = named(wrongDuty.docs, 'secretariat-plan');
  coverage.spec.dcterms.identifier = coverage.spec.commitment.attachmentKey = coverageKey(
    logicalKey(wrongDuty.docs, 'placement'), pin(wrongDuty, 'secretariat-undertaking').identity, 'performance',
    pin(wrongDuty, 'secretariat-acceptance').identity);
  // The prior period itself is sound. Put its effect on the corrected target so that the
  // bad cross-duty predecessor is the reason the profile rejects the input.
  named(wrongDuty.docs, 'secretariat-start').spec.commitment.targetKey = coverage.spec.dcterms.identifier;
  named(wrongDuty.docs, 'secretariat-end').spec.commitment.targetKey = coverage.spec.dcterms.identifier;
  assert.throws(() => readHistory(wrongDuty, returnAt, returnAt), /previous coverage has a different covers/);
});

test('a second resource cannot repeat a logical coverage key', () => {
  const input = fixture();
  addCoverage(input, 'duplicate-office-plan', 'office-undertaking', 'performance', 'orders-transfer', entered);
  assert.throws(() => readHistory(input, noon, entered), /duplicate logical coverage/);
});

test('without evidence of successor acceptance the outgoing period continues', () => {
  const input = fixture();
  recorded(input, 'office-acceptance').recordedAt = '2027-01-11T09:00:01Z';
  recorded(input, 'office-acceptance-act').recordedAt = '2027-01-11T09:00:01Z';
  const pending = readHistory(input, noon, entered);
  assert.deepEqual(pending.holders.performance, ['secretariat']);
  assert.equal(readHistory(input, noon, entered, 'placement').state, 'open');
  assert(!pending.evidence.includes(byId(input, 'office-acceptance')));
  assert.deepEqual(readHistory(input, noon, '2027-01-11T09:00:01Z').holders.performance, ['programme-office']);
});

test('a mandate first recorded after the cutoff cannot authorise the transfer or discharge', () => {
  const input = fixture();
  const mandate = byId(input, 'orders-handover-mandate');
  const available = '2027-01-11T09:00:01Z';
  input.facts.records[mandate] = { ...recorded(input, 'orders-transfer'), recordedAt: available };
  const pending = readHistory(input, noon, entered);
  const placement = readHistory(input, noon, entered, 'placement');
  assert(!pending.evidence.includes(mandate));
  assert(!placement.evidence.includes(mandate));
  assert.deepEqual(pending.holders.performance, ['secretariat']);
  assert.equal(placement.state, 'open');
  assert.deepEqual(readHistory(input, noon, available).holders.performance, ['programme-office']);
  assert.equal(readHistory(input, noon, available, 'placement').state, 'discharged');
});

test('missing effective time in the transfer instrument leaves the outgoing period in place', () => {
  const input = fixture();
  delete input.facts.transferTerms[byId(input, 'transfer-instrument')].effectiveAt;
  assert.deepEqual(readHistory(input, noon, entered).holders.performance, ['secretariat']);
  assert.equal(readHistory(input, noon, entered, 'placement').state, 'open');
});

test('a noon discharge cannot close a placement duty that first arose at 13:00', () => {
  const input = fixture();
  const triggeredAt = '2027-01-08T13:00:00Z';
  const request = named(input.docs, 'placement-request');
  request.spec.prov.endedAtTime = triggeredAt;
  Object.assign(recorded(input, 'placement-request'), { occurredAt: triggeredAt, recordedAt: triggeredAt });

  assert.equal(readHistory(input, noon, entered, 'placement').state, 'unestablished');
  const placement = readHistory(input, triggeredAt, entered, 'placement');
  assert.equal(placement.state, 'open');
  assert(!placement.effects.includes(byId(input, 'placement-discharge')));
  assert.deepEqual(readHistory(input, triggeredAt, entered).holders.performance, ['programme-office']);
});

test('express overlap retains both periods through the exclusive end', () => {
  const input = fixture();
  const end = '2027-01-08T13:00:00Z';
  input.facts.transferTerms[byId(input, 'transfer-instrument')].outgoingUntil = end;
  named(input.docs, 'secretariat-end').spec.commitment.effectiveFrom = end;
  const overlap = readHistory(input, noon, entered);
  assert.equal(overlap.state, 'open');
  assert.deepEqual(overlap.holders.performance, ['programme-office', 'secretariat']);
  assert.deepEqual(readHistory(input, end, entered).holders.performance, ['programme-office']);
});

test('an assignment or escalation alone cannot change coverage', () => {
  for (const type of ['assignment', 'escalation']) {
    const input = fixture();
    named(input.docs, 'orders-transfer').spec.commitment.decisionType = concept(type);
    input.facts.mandates[byId(input, 'orders-handover-mandate')][1].types = [type];
    assert.deepEqual(readHistory(input, noon, entered).holders.performance, ['secretariat'], type);
    assert.equal(readHistory(input, noon, entered, 'placement').state, 'open', type);
  }
});

test('delegation leaves the programme accountable', () => {
  const input = fixture();
  const monday = '2027-01-04T09:00:00Z';
  const recordedOn = '2027-01-04T09:01:00Z';
  const acceptance = 'programme-acceptance';
  const undertaking = 'programme-undertaking';
  changedDecision(input, acceptance, 'acceptance', 'programme', monday, recordedOn, ['orders-source']);
  cloneRecord(input, 'secretariat-undertaking', undertaking, recordedOn);
  addLink(input, undertaking, 'participant', 'programme');
  addLink(input, undertaking, 'underMandate', 'orders-handover-mandate');
  addLink(input, undertaking, 'acceptedByDecision', acceptance);
  addCoverage(input, 'programme-accountability', undertaking, 'accountability', acceptance, recordedOn);
  addEffect(input, { name: 'programme-start', type: 'attach', target: 'programme-accountability',
    time: monday, entry: recordedOn, support: ['orders-submitted', acceptance] });
  const result = readHistory(input, noon, entered);
  assert.deepEqual(result.holders, { accountability: ['programme'], performance: ['programme-office'] });
});

test('only the placement discharge is invalidated', () => {
  const input = fixture();
  const entry = '2027-01-12T12:00:00Z';
  const decision = 'placement-adjudication';
  changedDecision(input, decision, 'adjudication', 'overseer', entry, entry, ['placement-source']);
  addEffect(input, { name: 'placement-invalidated', type: 'invalidate', target: 'placement',
    time: noon, entry, support: ['placement-discharge'], decision, older: 'placement-discharge', rule: 'place-record' });
  const before = readHistory(input, noon, entered, 'placement');
  const placement = readHistory(input, noon, entry, 'placement');
  const after = readHistory(input, noon, entry);
  assert.equal(before.state, 'discharged');
  assert.equal(placement.state, 'open');
  assert.deepEqual(after.holders.performance, ['programme-office']);
  assert(placement.evidence.includes(byId(input, 'placement-adjudication')));
  assert(placement.evidence.includes(byId(input, 'placement-discharge')));
  assert(!before.evidence.includes(byId(input, 'placement-adjudication')));
  const reversed = { ...input, docs: [...input.docs].reverse() };
  assert.deepEqual(readHistory(reversed, noon, entry, 'placement'), placement);
  assert.deepEqual(readHistory(reversed, noon, entry), after);
});

test('coverage without express overlap exposes a conflict in either file order', () => {
  const input = fixture();
  const names = ['secretariat-end', ...input.docs.filter(doc => doc.kind === 'Statement' &&
    doc.spec.subject.name === 'secretariat-end').flatMap(doc => [doc.metadata.name, doc.metadata.name + '-status'])];
  input.docs = input.docs.filter(doc => !names.includes(doc.metadata.name));
  const result = readHistory(input, noon, entered);
  assert.equal(result.state, 'conflict');
  assert.deepEqual(result.holders.performance, ['programme-office', 'secretariat']);
  input.docs.reverse();
  assert.deepEqual(readHistory(input, noon, entered), result);
});

test('effect revisions can themselves be revised and a visible cycle fails', () => {
  const input = fixture();
  const correction = 'placement-adjudication';
  const reverse = 'placement-adjudication-review';
  const correctedAt = '2027-01-12T12:00:00Z';
  const restoredAt = '2027-01-13T12:00:00Z';
  changedDecision(input, correction, 'adjudication', 'overseer', correctedAt, correctedAt, ['placement-source']);
  changedDecision(input, reverse, 'adjudication', 'overseer', restoredAt, restoredAt, ['placement-source']);
  addEffect(input, { name: 'placement-invalidated', type: 'invalidate', target: 'placement',
    time: noon, entry: correctedAt, support: ['placement-discharge'], decision: correction,
    older: 'placement-discharge', rule: 'place-record' });
  addEffect(input, { name: 'placement-restored', type: 'invalidate', target: 'placement',
    time: noon, entry: restoredAt, support: ['placement-invalidated'], decision: reverse,
    older: 'placement-invalidated', rule: 'place-record' });
  assert.equal(readHistory(input, noon, correctedAt, 'placement').state, 'open');
  assert.equal(readHistory(input, noon, restoredAt, 'placement').state, 'discharged');
  addLink(input, 'placement-discharge', 'revisesEffect', 'placement-restored');
  assert.equal(readHistory(input, noon, correctedAt, 'placement').state, 'open');
  assert.throws(() => readHistory(input, noon, restoredAt, 'placement'), /cyclic effect revision/);
});

test('transfer requires recorded actors and subjects before both coverage changes and discharge', () => {
  const march = '2027-03-31T00:00:00Z';
  const june = '2027-06-30T00:00:00Z';
  for (const name of ['programme-office', 'overseer', 'placement-source', 'orders-source']) {
    const input = fixture();
    input.facts.records[byId(input, name)] = { graph: recorded(input, 'orders-transfer').graph, recordedAt: june };
    const p = validateCommitments(input.docs, input.facts);
    const read = (name, cutoff) => historyAt(p, logicalKey(input.docs, name), march, cutoff);
    const prior = read('plan', march);
    assert(!prior.holders.performance.includes('programme-office'), name);
    if (name !== 'orders-source') assert.deepEqual(prior.holders.performance, ['secretariat'], name);
    assert.notEqual(read('placement', march).state, 'discharged', name);
    assert.deepEqual(read('plan', june).holders.performance, ['programme-office'], name);
    assert.equal(read('placement', june).state, 'discharged', name);
  }
});
