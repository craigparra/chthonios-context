import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPin } from './revision.js';
import { extendView, ref, resource, term } from './claim-membership.js';
import { reviewView, impact, active, reverse } from './claim-review.js';

const statement = name => ref('Statement', name);
const spec = (v, name) => resource(v, statement(name)).spec;
const orders = statement('S-orders');

test('refinement alone does not transmit a challenge', () => {
  const v = reviewView();
  assert.deepEqual(impact(v, orders), { result: 'satisfied', promotions: ['P1'], findings: ['finding-1'] });
  assert.deepEqual(impact(v, statement('S-billing')).promotions, []);
  for (const id of ['k2', 'Q1', 'Q2']) assert.deepEqual(impact(v, statement(id)).promotions, ['P1', 'P2']);
  assert.deepEqual(impact(v, ref('Entity', 'independent-contract-trace')).findings, ['finding-2']);
});

test('candidate review precedes a bounded local suspension', () => {
  const v = reviewView();
  assert.deepEqual(active(v, '2026-12-17T03:39:59Z'), ['P1', 'P2']);
  assert.deepEqual(active(v, '2026-12-17T03:40:00Z'), ['P2']);
  assert.deepEqual(active(v, v.cutoff), ['P1', 'P2']);
});

test('a direct challenge to membership or a local copy has bounded impact', () => {
  const v = reviewView();
  assert.deepEqual(impact(v, statement('member-Q1')).promotions, ['P1', 'P2']);
  assert.deepEqual(impact(v, statement('local-Q1')).promotions, ['P2']);
  assert.deepEqual(impact(v, ref('Claim', 'claim-1')).promotions, []);
  assert.deepEqual(impact(v, ref('Decision', 'decision-2')).promotions, ['P2']);
  assert.deepEqual(impact(v, statement('source-orders')).promotions, []);
  assert.deepEqual(impact(v, ref('Claim', 'claim-2')).findings, ['finding-1', 'finding-2']);
});

test('incomplete scope, hidden links and restricted grants release no identities', () => {
  for (const mutate of [
    v => { v.grant.graphs.pop(); },
    v => { v.grant.until = v.cutoff; },
    v => { v.caller.name = 'challenger'; },
    v => { v.grant.scope = 'Audit'; },
    v => { v.actions.pop(); },
    v => { v.coverage.delete(reverse(v.actions[1].graph, term('commitment', 'examined'))); },
    v => { v.coverage.delete(reverse(v.actions[0].graph, term('claim', 'reliedOnPromotion'))); },
    v => {
      const hidden = resource(v, statement('use-1'));
      v.docs.splice(v.docs.indexOf(hidden), 1);
      v.coverage.delete('context.chthonios.org/v1/claim-demo/Statement/use-1');
    },
  ]) {
    const v = reviewView();
    mutate(v);
    assert.deepEqual(impact(v, orders), { result: 'indeterminate', promotions: [], findings: [] }, String(mutate));
  }
});

test('an invalid dependency cannot silently erase a candidate or redirect the challenge', () => {
  for (const mutate of [
    v => { spec(v, 'review-1-orders').object = statement('S-billing'); },
    v => { spec(v, 'decision-1-basis').object.name = 'review-2'; },
    v => { spec(v, 'P1-authorised').object.name = 'decision-2'; },
    v => { spec(v, 'use-2').subject.name = 'finding-1'; },
    v => { spec(v, 'use-1').object.namespace = 'another'; },
    v => { spec(v, 'challenge').context.name = 'orders'; },
    v => { spec(v, 'use-1-status').object.name = 'rejected'; },
    v => { v.bindings.find(b => b.link.name === 'use-1').recordedAt = v.cutoff; },
    v => {
      spec(v, 'pin-S-orders-challenge-log-resourceRevision').object = '2';
      v.bindings.find(b => b.link.name === 'challenge').revision = '2';
    },
  ]) {
    const v = reviewView();
    mutate(v);
    assert.deepEqual(impact(v, orders), { result: 'violated', promotions: [], findings: [] }, String(mutate));
  }
});

test('only the authorised local Effect can establish suspension', () => {
  for (const mutate of [
    v => { spec(v, 'suspend-actor').object.name = 'audit-authority'; },
    v => { spec(v, 'pause-target').object.name = 'P2'; },
    v => { resource(v, ref('Decision', 'suspend')).spec.commitment.authorisedScope = 'Audit'; },
    v => { resource(v, ref('Effect', 'pause')).spec.commitment.effectiveFrom = v.cutoff; },
  ]) {
    const v = reviewView();
    mutate(v);
    assert.deepEqual(active(v, '2026-12-17T03:41:00Z'), []);
    assert.deepEqual(impact(v, orders).promotions, ['P1']);
  }
});

test('a separately pinned finding must use the exact revision approved by its Decision', () => {
  const v = reviewView();
  const original = spec(v, 'use-1-object').object.name;
  const revised = original + '-second';
  const copies = structuredClone(v.docs.filter(d => d.metadata.name.startsWith(original)));
  for (const d of copies) {
    d.metadata.name = d.metadata.name.replace(original, revised);
    if (d.kind !== 'Statement') continue;
    d.spec.subject.name = revised;
    if (d.spec.predicate.name === 'resourceRevision') d.spec.object = '2';
  }
  extendView(v, copies, { bindings: [], owners: [], coverage: 'complete' });
  spec(v, 'use-1-object').object.name = revised;
  v.bindings.find(b => b.link.name === 'use-1').revision = '2';
  for (const id of ['use-1', 'decision-1-P1'])
    assert.equal(checkPin(v, resource(v, statement(id)), 'object'), 'satisfied');
  assert.deepEqual(impact(v, orders), { result: 'violated', promotions: [], findings: [] });
});
