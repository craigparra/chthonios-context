import assert from 'node:assert/strict';
import { test } from 'node:test';
import { key } from './memory-profile.js';
import { checkPin } from './revision.js';
import { claimView, extendView, membership, originCount, ref, resource, search, term } from './claim-membership.js';

const claim = n => ref('Claim', 'claim-' + n);
const decision = n => ref('Decision', 'admit-' + n);
const statement = name => ref('Statement', name);
const doc = (view, name) => resource(view, statement(name));
const check = (view, n = 2, ruling = n) => membership(view, claim(n), decision(ruling));
const ids = ({ canonical, qualifications, sources }) => [canonical, ...qualifications, ...sources].map(r => r.name);

test('the expression survives a source retraction without overwriting either status', () => {
  const direct = claimView('sources');
  assert.equal(resource(direct, claim(1)), undefined);
  assert.equal(doc(direct, 'S-orders').spec.predicate.name, 'readsField');
  for (const stage of ['original', 'after-retraction']) {
    const view = claimView(stage);
    const result = check(view, 1);
    assert.deepEqual(ids(result), ['K', 'S-billing', 'S-orders']);
    for (const [name, graph, author, status] of [
      ['S-orders', 'orders', 'analyst', 'accepted'], ['S-billing', 'billing', 'billing-team', 'candidate'],
      ['K', 'propositions', 'curator', 'draft'],
    ]) {
      assert.equal(doc(view, name).spec.context.name, graph);
      assert.equal(doc(view, name + '-author').spec.object.name, author);
      assert.equal(doc(view, name + '-status').spec.object.name, status);
    }
    assert.equal(Boolean(doc(view, 'orders-retraction')), stage === 'after-retraction');
    assert.equal(originCount(view, result.sources), 1);
    assert.equal(originCount(view, [result.canonical]), 0);
  }
});

test('the decision selects its own spelling and every reviewed constituent', () => {
  const view = claimView('corrected');
  assert.deepEqual(ids(check(view)), ['K2', 'Q1', 'Q2']);
  assert.deepEqual(ids(check(view, 2, 'correction')), ['K2', 'Q1', 'Q2']);
  assert.equal(doc(view, 'canonical-2'), undefined);
  assert.equal(doc(view, 'canonical-corrected').spec.object.name, 'K2');
  assert.deepEqual(check(view, 2, 1), { result: 'violated' });
});

test('partial coverage cannot prove absence or return a truncated list', () => {
  const view = claimView();
  const member = doc(view, 'member-Q2');
  view.docs.splice(view.docs.indexOf(member), 1);
  assert.deepEqual(check(view), { result: 'violated' });
  view.coverage.delete(key(statement('member-Q2')));
  view.coverage.delete(search(member.spec.context, claim(2), term('claim', 'qualification')));
  assert.deepEqual(check(view), { result: 'indeterminate' });
  const empty = claimView();
  empty.coverage.delete(search(doc(empty, 'K').spec.context, claim(1), term('claim', 'qualification')));
  assert.deepEqual(check(empty, 1), { result: 'indeterminate' });
});

test('membership checks exact identity, role, graph, authorship, meaning and revision', () => {
  for (const [label, mutate] of Object.entries({
    twoCanonical(view) {
      const extra = structuredClone(doc(view, 'canonical-2'));
      extra.metadata.name = 'extra';
      view.docs.push(extra);
    },
    rdfStatement(view) { doc(view, 'member-Q1').spec.object.apiVersion = 'rdf.chthonios.org/v1'; },
    newCondition(view) { doc(view, 'Q2').spec.object.name = 'contract-8'; },
    wrongGraph(view) { doc(view, 'K2').spec.context.name = 'orders'; },
    wrongAuthor(view) { doc(view, 'claim-2-author').spec.object.name = 'analyst'; },
    otherLink(view) { doc(view, 'member-Q2').metadata.name = 'replacement'; },
    swapped(view) { doc(view, 'member-Q2').spec.object.name = 'Q1'; },
    recreated(view) { view.bindings.find(b => b.endpoint.name === 'K2').identity += '-new'; },
    wrongAssessment(view) { doc(view, 'admit-2-review').spec.object.name = 'D1'; },
  })) {
    const view = claimView();
    mutate(view);
    assert.deepEqual(check(view), { result: 'violated' }, label);
  }
});

test('independent Claims survive an explicit equivalence review and shared stewardship', () => {
  const view = claimView('independent');
  assert.deepEqual(ids(check(view, 1)), ['K', 'S-billing', 'S-orders']);
  assert.deepEqual(ids(check(view, 3)), ['K3']);
  assert.equal(resource(view, claim(4)), undefined);
  const shared = claimView('consolidated');
  assert.deepEqual(ids(check(shared, 4)), ['K4']);
  assert.deepEqual(ids(check(shared, 3)), ['K3']);
  assert.deepEqual(ids(check(shared, 1)), ['K', 'S-billing', 'S-orders']);
  assert.equal(doc(shared, 'equivalence').spec.predicate.name, 'equivalentTo');
  assert.deepEqual([1, 3].map(i => doc(shared, 'derived-' + i).spec.object.name), ['claim-1', 'claim-3']);
});

test('older access, original wording and full references survive the correction', () => {
  const view = claimView('corrected');
  assert.equal(view.archive[0].doc.metadata.annotations.expression, 'Ledger reads Orders orderNubmer.');
  assert.equal(doc(view, 'canonical-corrected').metadata.annotations.expression, 'Ledger reads Orders orderNumber.');
  view.docs.reverse();
  view.bindings.reverse();
  doc(view, 'member-Q1').spec.predicate.name = 'QUALIFICATION';
  assert.deepEqual(ids(membership(view, ref('Claim', 'CLAIM-2'), decision(2))), ['K2', 'Q1', 'Q2']);
  view.archive.length = 0;
  view.coverage.delete(key(statement('canonical-2')));
  view.coverage.delete(search(doc(view, 'K2').spec.context, claim(2), term('claim', 'canonicalStatement')));
  assert.deepEqual(check(view), { result: 'indeterminate' });
});

test('a missing or inconsistent approval cannot authorise an expression', () => {
  for (const [label, mutate] of Object.entries({
    scope(v) { resource(v, decision(2)).spec.commitment.authorisedScope = 'Spelling only'; },
    absent(v) { delete resource(v, decision(2)).spec.commitment; },
    wrongRole(v) { doc(v, 'member-Q1').spec.object = 'Q1'; },
    noReview(v) { delete resource(v, ref('Determination', 'D2')).spec.commitment; },
    missingStatus(v) { v.docs = v.docs.filter(d => d !== doc(v, 'admit-2-review-status')); },
    later(v) { v.bindings.find(b => b.link.name === 'admit-2-member-Q2').recordedAt = '2026-12-17T06:00:00Z'; },
  })) {
    const view = claimView('corrected', mutate);
    assert.deepEqual(check(view), { result: 'violated' }, label);
  }
});

test('provenance and ownership are independent of the identical source triples', () => {
  const view = claimView();
  const { sources } = check(view, 1);
  view.origins[0].occurrence = 'urn:orders:observation:43';
  assert.equal(originCount(view, sources), 2);
  view.owners.set(key(ref('Entity', 'orders')), ref('Organization', 'billing-team'));
  assert.deepEqual(check(view, 1), { result: 'violated' });
});

// Point only one relationship at a different, independently corroborated
// revision entity. The two pins remain individually valid.
function splitPin(view, name, side, field, value) {
  const pin = doc(view, name + '-' + side);
  const original = pin.spec.object;
  const alternative = structuredClone(resource(view, original));
  alternative.metadata.name += '-alternative';
  const links = view.docs.filter(d => d.kind === 'Statement' && key(d.spec.subject) === key(original));
  const copies = structuredClone(links);
  for (const copy of copies) {
    copy.metadata.name += '-alternative';
    copy.spec.subject.name = alternative.metadata.name;
    if (copy.spec.predicate.name === field) copy.spec.object = value;
  }
  pin.spec.object.name = alternative.metadata.name;
  extendView(view, [alternative, ...copies], { coverage: 'complete', owners: [], bindings: [] });
  const binding = view.bindings.find(b => key(b.link) === key(statement(name)) && b.side === side);
  const fields = { resourceRevision: 'revision', resourceIdentity: 'identity', issuingContext: 'issuer' };
  binding[fields[field]] = value;
  assert.equal(checkPin(view, doc(view, name), side), 'satisfied');
}

test('individually valid pins must agree across review, admission and expression', () => {
  for (const [name, side, field, other, n] of [
    ['D2-examined-Q2', 'object', 'resourceRevision', 'member-Q2', 2],
    ['D1-examined-S-orders', 'object', 'resourceIdentity', 'source-orders', 1],
    ['admit-2-claim', 'object', 'issuingContext', 'D2-assesses', 2],
    ['canonical-2', 'subject', 'resourceIdentity', 'admit-2-claim', 2],
  ]) {
    const view = claimView();
    splitPin(view, name, side, field, 'other');
    assert.equal(checkPin(view, doc(view, other), 'object'), 'satisfied');
    assert.deepEqual(check(view, n), { result: 'violated' }, name);
  }
});

test('malformed subjects cannot crash or escape a partial membership search', () => {
  const view = claimView();
  delete doc(view, 'S-billing-author').spec.subject.apiVersion;
  assert.equal(check(view).result, 'satisfied');
  const member = doc(view, 'member-Q1');
  view.coverage.delete(search(member.spec.context, claim(2), member.spec.predicate));
  delete member.spec.subject.apiVersion;
  assert.deepEqual(check(view), { result: 'violated' });
});
