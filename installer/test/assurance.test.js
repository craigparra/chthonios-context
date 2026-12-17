import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, readProfile } from './graph-profile.js';
import { key } from './memory-profile.js';
import { assessReliance } from './assurance.js';

const profile = readProfile('revision');
const ref = (group, kind, name, namespace = 'orders') =>
  ({ apiVersion: group + '.chthonios.org/v1', kind, name, namespace });
const pin = endpoint => ({ endpoint, issuer: 'urn:orders', identity: endpoint.name + '-41', revision: '7' });
const outcome = name => ref('skos', 'Concept', name, 'commitment');
const target = pin(ref('prov', 'Entity', 'mapping'));
const graph = ref('prov', 'Entity', 'graph');
const owner = ref('prov', 'Organization', 'team');
const doc = ({ apiVersion, kind, namespace, name }) => ({ apiVersion, kind, metadata: { namespace, name } });
const coverage = new Map([graph, owner, target.endpoint].map(r => [key(r), 'complete']));
const restricted = evaluate(profile, target.endpoint, {
  cutoff: '2026-12-17T02:00:00Z', docs: [graph, owner, target.endpoint].map(doc), terms: [],
  owning: { graph, owner }, owners: new Map([[key(graph), owner]]), coverage,
});
const now = '2026-12-17T02:00:00Z';
const window = { from: '2026-12-17T01:00:00Z', until: '2026-12-18T01:00:00Z' };

function fixture() {
  const actor = ref('prov', 'Agent', 'recipient');
  const assessor = ref('prov', 'Agent', 'reviewer');
  const scope = { target, criterion: pin(ref('commitment', 'Requirement', 'revision-check')),
    purpose: profile.operation, basis: [pin(graph), pin(ref('prov', 'Entity', 'policy'))] };
  const grant = actor => structuredClone({ ...scope, actor, ...window, active: true });
  const request = { ...structuredClone(scope), actor, instant: now, delegate: true,
    grants: { operation: grant(actor), reviewer: grant(assessor) } };
  const assurances = restricted.issues.map((issue, i) => structuredClone({
    determination: ref('commitment', 'Determination', 'review-' + i), issue,
    assesses: target, assessor, criterion: scope.criterion, examined: scope.basis,
    purpose: scope.purpose, assessedAt: window.from, until: window.until, outcome: outcome('satisfied'),
  }));
  return { report: structuredClone(restricted), request, assurances };
}

const decide = ({ report, request, assurances }) => assessReliance(report, request, assurances);
test('delegation preserves uncertainty and covers each protected lookup separately', () => {
  const f = fixture();
  assert.ok(f.report.issues.length > 1);
  f.assurances[0].assesses.endpoint.name = 'MAPPING';
  f.assurances[0].examined.reverse();
  assert.deepEqual(decide(f), { direct: 'indeterminate', permitted: true });
  f.assurances.pop();
  assert.equal(decide(f).permitted, false);
});

test('authority, scope, freshness and evidence are independent requirements', () => {
  for (const change of [
    a => a.until = now, a => a.assessedAt = window.until, a => a.purpose = 'publish',
    a => a.assesses.endpoint.namespace = 'other', a => a.assesses.revision = '8',
    a => a.criterion.revision = '8', a => a.assessor.name = 'stranger',
    a => a.examined[0].identity = 'recreated', a => a.examined[0].issuer = 'other',
    a => a.examined[0].revision = '6', a => a.examined.pop(), a => a.examined.fill(a.examined[0]),
    a => delete a.determination, a => a.determination.apiVersion = 'other/v1',
    a => a.issue.subject = 'other', a => a.issue.rule = 'other', a => a.issue.evidence = 'other',
    a => a.outcome.namespace = 'other', (_, r) => r.delegate = false,
    (_, r) => r.grants.reviewer.active = false, (_, r) => r.grants.reviewer.until = now,
    (_, r) => r.grants.reviewer.from = window.until, (_, r) => r.grants.reviewer.purpose = 'other',
    (_, r) => r.grants.reviewer.criterion.identity = 'other', (_, r) => delete r.basis,
    (_, r) => delete r.grants.operation, (_, r) => r.instant = 'invalid',
  ]) {
    const f = fixture();
    change(f.assurances[0], f.request);
    assert.equal(decide(f).permitted, false, String(change));
  }
});

test('a batch cannot reuse a determination or include a different lookup', () => {
  const f = fixture();
  const extra = structuredClone(f.assurances[0]);
  f.assurances.push(extra);
  assert.equal(decide(f).permitted, false);
  extra.determination.name = 'extra';
  extra.issue.evidence = 'unrelated';
  assert.equal(decide(f).permitted, false);
});

test('a conflicting determination or known violation blocks reliance', () => {
  for (const name of ['disputed', 'insufficient', 'unsatisfied']) {
    const f = fixture();
    f.assurances[0].outcome = outcome(name);
    assert.equal(decide(f).permitted, false);
  }
  const f = fixture();
  f.report.result = f.report.issues[0].result = 'violated';
  assert.deepEqual(decide(f), { direct: 'violated', permitted: false });
});

test('direct satisfaction still needs current operation authority', () => {
  const { request } = fixture();
  const check = () => assessReliance({ result: 'satisfied', issues: [] }, request, []);
  request.delegate = false;
  request.grants.operation.from = now;
  assert.equal(check().permitted, true);
  request.instant = window.until;
  assert.equal(check().permitted, false);
});

test('adverse findings block reliance even when the direct report is satisfied', () => {
  const f = fixture();
  f.report = { result: 'satisfied', issues: [] };
  f.request.delegate = false;
  assert.deepEqual(decide(f), { direct: 'satisfied', permitted: true });
  for (const name of ['disputed', 'insufficient', 'unsatisfied']) {
    f.assurances[0].outcome = outcome(name);
    assert.deepEqual(decide(f), { direct: 'satisfied', permitted: false }, name);
  }
});

test('ordinary review and confidential suspension return identical public responses', () => {
  const respond = f => decide(f).permitted ? { status: 'allowed' } : { status: 'pending' };
  const review = fixture();
  review.assurances = [];
  const suspension = fixture();
  suspension.request.grants.operation.active = false;
  assert.deepEqual(respond(review), { status: 'pending' });
  assert.deepEqual(respond(suspension), respond(review));
});
