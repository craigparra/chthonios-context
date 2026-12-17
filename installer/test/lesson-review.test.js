import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonView, ref, resource } from './lesson-formation.js';
import { usesOf } from './lesson-use.js';
import { ledgerAt, impactOf, deliveryAt } from './lesson-review.js';

const load = () => lessonView('correction');
function ask(view, name) {
  const cutoff = view.challenge.times[name] ?? view.correction.times[name];
  return { actor: view.use.reader, cutoff };
}
const at = (name, view = load()) => ledgerAt(view, ask(view, name));

test('alias reuse blocks stale proof', () => {
  const view = load();
  assert.deepEqual(at('lost-notice', view).review, ['finding-82']);
  for (const c of ['lost-notice', 'no-alternative', 'insufficient-proof']) {
    assert.equal(at(c, view).certified, false);
    assert.equal(at(c, view).dutyOpen, true);
  }
  assert.equal(at('certified', view).dutyOpen, true);
  assert.equal(at('disposed', view).dutyOpen, false);
  assert.equal(at('published-L2', view).eligibleRevision, null);
  assert.equal(at('approved-L2', view).eligibleRevision, 'L2');
});

test('chronology survives reversing pages and queries', () => {
  const view = lessonView('correction', 'reversed');
  const stages = [
    ['unrelated', [], 'L1', false, true],
    ['submitted', [], 'L1', false, true],
    ['lost-notice', ['finding-82'], null, false, true],
    ['certified', ['finding-82'], null, true, true],
    ['disposed', ['finding-82'], null, true, false],
    ['reaffirmed', [], null, true, false],
    ['published-L2', [], null, true, false],
    ['approved-L2', [], 'L2', true, false],
  ];
  for (const [name, review, eligibleRevision, certified, dutyOpen] of stages.reverse()) {
    assert.deepEqual(at(name, view), { review, eligibleRevision, certified, dutyOpen }, name);
  }
  assert.deepEqual(usesOf(view, view.use.revision.endpoint).dependent, ['finding-82', 'provisional']);
});

test('impact links the exact Orders assertion to adopting graphs and original decisions', () => {
  const v = load();
  const request = ask(v, 'approved-L2');
  const impact = impactOf(v, request, ref('Statement', 's-ORDERS-reader'));
  assert.deepEqual(impact, {
    contributions: ['C1'], revisions: ['L1'], adoptions: ['A1', 'orders-training'],
    dependent: ['finding-82'], independent: ['finding-83'], proposals: ['provisional'],
  });
  assert.equal(impactOf(v, request, ref('Statement', 'S-orders-reader', 'lesson-demo', 'rdf')), null);
  assert.equal(ledgerAt(v, { ...request, actor: v.use.performer.endpoint }), null);
  v.use.coverage = 'partial';
  assert.equal(ledgerAt(v, request), null);
});

test('the same pending brief is visible for ordinary review or a protected suspension', () => {
  const hidden = lessonView('challenge');
  const routine = structuredClone(hidden);
  routine.challenge.pendingReview = true;
  routine.challenge.suspension.recordedAt = '2026-12-06T10:00:00Z';
  routine.challenge.verified.recordedAt = routine.challenge.suspension.recordedAt;
  const request = { actor: hidden.use.owners[0].owner, cutoff: hidden.cutoff };
  const answer = deliveryAt(hidden, request);
  assert.deepEqual(answer, { status: 'pending', guidance: hidden.approval.release.payload });
  assert.deepEqual(deliveryAt(routine, request), answer);
  assert.equal(at('lost-notice', routine).eligibleRevision, null);
  assert.deepEqual(deliveryAt(hidden, { ...request, cutoff: hidden.use.cutoff }), { status: 'pending' });
  hidden.approval.release.active = false;
  assert.deepEqual(deliveryAt(hidden, request), { status: 'pending' });
});

test('a verified conflict blocks stale proof even before the policy Effect takes effect', () => {
  const v = lessonView('challenge');
  const request = { actor: v.use.reader, cutoff: v.challenge.verified.recordedAt };
  assert.deepEqual(ledgerAt(v, request), { review: [], eligibleRevision: null, certified: false, dutyOpen: true });
  v.challenge.notice.delivered = true;
  assert.equal(at('lost-notice', v).eligibleRevision, null);
});

test('the successor needs actual coverage, contract proof and a separate disposition', () => {
  const v = load();
  v.challenge.closeReview.recordedAt = '2026-12-06T09:00:00Z';
  assert.deepEqual(at('approved-L2', v), {
    review: ['finding-82'], eligibleRevision: 'L2', certified: true, dutyOpen: false,
  });
  const wrong = lessonView('challenge');
  wrong.challenge.independent.reader = wrong.challenge.proof.reader;
  assert.deepEqual(at('reaffirmed', wrong).review, ['finding-82']);
  resource(wrong, ref('Statement', 'successor-coverage-covers')).spec.object = wrong.challenge.billingDuty.record.endpoint;
  assert.equal(at('lost-notice', wrong), null);
});

test('the original authority and fresh specialist evidence must hold through certification', () => {
  for (const change of [
    c => { delete c.alternative; },
    c => { c.alternative.from = c.conflict.recordedAt; },
    c => { c.fresh.grant.until = c.certificate.fields.decidedAt; },
    c => { c.proof.disputed = true; },
    c => { c.proof.reader = c.independent.reader; },
    c => { c.fresh = c.insufficient; },
    c => { c.certificate.grant.until = c.certificate.fields.decidedAt; },
  ]) {
    const v = lessonView('challenge');
    change(v.challenge);
    const result = at('disposed', v);
    assert.equal(result.certified, false, String(change));
    assert.equal(result.dutyOpen, true);
  }
});

test('Billing disposition checks mandate at the act and cannot discharge Orders', () => {
  const v = lessonView('challenge');
  const c = v.challenge;
  const before = structuredClone(resource(v, c.ordersDuty.record.endpoint));
  c.disposition.grant.until = c.disposition.fields.decidedAt;
  assert.equal(at('disposed', v).dutyOpen, true);
  c.disposition.grant.until = c.discharge.fields.effectiveFrom;
  assert.equal(at('disposed', v).dutyOpen, true);
  c.disposition.grant.until = c.cutoff;
  assert.equal(at('disposed', v).dutyOpen, false);
  assert.deepEqual(resource(v, c.ordersDuty.record.endpoint), before);
  resource(v, ref('Statement', 'close-billing-affects')).spec.object = c.ordersDuty.record.endpoint;
  assert.equal(at('disposed', v).dutyOpen, true);
});

test('A2 cannot inherit a Decision, broaden mandatory scope or hide changed guidance', () => {
  for (const change of [
    v => { resource(v, ref('Statement', 'approve-2-role')).spec.object = v.approval.applications[0].decision.endpoint; },
    v => { resource(v, ref('Adoption', 'A2')).spec.lesson.conditions = 'All mappings.'; },
    v => { resource(v, v.correction.procedure.endpoint).spec.dcterms.title = 'Check aliases only.'; },
    v => { v.correction.approval.reviewer.from = v.correction.times['approved-L2']; },
    v => { resource(v, ref('Statement', 'L2-predecessor')).spec.predicate.kind = 'ObjectProperty'; },
  ]) {
    const v = load();
    change(v);
    assert.equal(at('approved-L2', v).eligibleRevision, null, String(change));
  }
});

test('a disputed or expired basis cannot authorise final disposition', () => {
  const v = lessonView('challenge');
  const { fresh, disposition } = v.challenge;
  fresh.grant.until = disposition.fields.decidedAt;
  assert.deepEqual(at('disposed', v), {
    review: ['finding-82'], eligibleRevision: null, certified: true, dutyOpen: true,
  });
});

test('a missing policy link or an unverified source cannot establish a suspension', () => {
  const v = lessonView('challenge');
  const target = resource(v, ref('Statement', 'suspend-A1-affects'));
  target.spec.object = ref('Adoption', 'orders-training');
  assert.equal(at('lost-notice', v), null);
  target.spec.object = v.use.adoption.endpoint;
  v.challenge.conflict.namespace = v.challenge.conflict.originalNamespace;
  assert.equal(at('lost-notice', v), null);
});

test('the approved correction replaces the recipient brief without disclosing the review', () => {
  const v = load();
  const request = { actor: v.use.owners[0].owner, cutoff: v.cutoff };
  assert.deepEqual(deliveryAt(v, request), { status: 'clear', guidance: v.correction.approval.release.payload });
  v.correction.approval.release.active = false;
  assert.deepEqual(deliveryAt(v, request), { status: 'pending' });
});

test('proof and authority must survive until discharge, independently of the certificate', () => {
  for (const expire of [
    v => v.challenge.proof, v => v.challenge.fresh.grant,
    v => v.challenge.alternative, v => v.approval.applications[0].grant,
  ]) {
    const v = lessonView('challenge');
    expire(v).until = v.challenge.discharge.fields.effectiveFrom;
    const outcome = at('disposed', v);
    assert.equal(outcome.certified, true);
    assert.equal(outcome.dutyOpen, true, String(expire));
  }
});

test('terminal Effects must retain their own independently bound identity and revision', () => {
  for (const field of ['identity', 'revision']) {
    const v = lessonView('challenge');
    v.challenge.discharge.record[field] += '-changed';
    v.challenge.closeReview.record[field] += '-changed';
    assert.deepEqual(at('reaffirmed', v), {
      review: ['finding-82'], eligibleRevision: null, certified: true, dutyOpen: true,
    });
  }
});

test('the contract route checks the applicable operation grant even with alias clearance suspended', () => {
  for (const change of [
    g => { g.adoption = g.target; },
    g => { g.audience = 'Orders'; },
    g => { g.use = 'Training'; },
    g => { g.purpose = 'consult'; },
    g => { g.criterion.identity += '-changed'; },
    g => { g.target.revision += '-changed'; },
    g => { g.basis[0] = g.basis[1]; },
  ]) {
    const v = lessonView('challenge');
    change(v.approval.applications[0].grant);
    assert.equal(at('certified', v).certified, false, String(change));
  }
});

test('an otherwise timely specialist finding of insufficient proof cannot certify', () => {
  const v = lessonView('challenge');
  const { fresh, insufficient } = v.challenge;
  fresh.fields.outcome = insufficient.fields.outcome;
  resource(v, fresh.record.endpoint).spec.commitment.outcome = insufficient.fields.outcome;
  assert.equal(at('disposed', v).certified, false);
});

test('a missing or delayed stand on 83 leaves the impact review unresolved', () => {
  const v = lessonView('challenge');
  const c = v.challenge;
  c.stands.recordedAt = c.times.certified;
  assert.equal(at('lost-notice', v), null);
  assert.deepEqual(at('certified', v).review, ['finding-82']);
  delete c.stands;
  assert.equal(at('certified', v), null);
});

test('suspension and A2 require C3’s exact Billing graph at submission', () => {
  for (const change of [
    v => { delete v.challenge.conflict.graph; },
    v => { resource(v, ref('Statement', 'C3-inGraph')).spec.object = ref('Entity', 'orders'); },
    v => { v.bindings.find(b => b.link.name === 'C3-inGraph').identity = 'replacement'; },
    v => { v.bindings.find(b => b.link.name === 'C3-inGraph').recordedAt = v.challenge.times.submitted; },
  ]) {
    const v = load();
    change(v);
    assert.equal(at('lost-notice', v), null, String(change));
    assert.equal(at('approved-L2', v), null, String(change));
    assert.deepEqual(deliveryAt(v, { actor: v.use.owners[0].owner, cutoff: v.cutoff }), { status: 'pending' });
  }
});
