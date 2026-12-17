import test from 'node:test';
import assert from 'node:assert/strict';
import { key } from './memory-profile.js';
import { ref, resource, originCount, search, term, reference } from './claim-membership.js';
import { promotion, promotionView } from './claim-promotion.js';
import { checkPin } from './revision.js';

const statement = name => ref('Statement', name);
const spec = (v, name) => resource(v, statement(name)).spec;
const allowed = { result: 'satisfied', permitted: true };
const uncertain = { result: 'indeterminate', permitted: false };
const conflict = { result: 'violated', permitted: false };

function run(name, change = () => {}) {
  const view = promotionView();
  const request = view.requests[name];
  change(view, request);
  return promotion(view, ref('Promotion', name.toLowerCase()), request);
}

function hide(view, name, partial = false) {
  const doc = resource(view, statement(name));
  view.docs.splice(view.docs.indexOf(doc), 1);
  if (partial) {
    view.coverage.delete(key(reference(doc)));
    const { context, subject, predicate } = doc.spec;
    view.coverage.delete(search(context, subject, predicate));
  }
}

test('both authorities accept the entire admitted expression without adding origins', () => {
  for (const name of ['P1', 'P2']) assert.deepEqual(run(name), allowed);
  const view = promotionView();
  const sources = ['S-orders', 'S-billing'];
  assert.equal(originCount(view, sources.map(statement)), 1);
  assert.equal(originCount(view, [...sources, 'K2', 'local-K2', 'local-Q1', 'local-Q2'].map(statement)), 1);
});

test('missing links violate complete exports and remain uncertain on partial pages', () => {
  for (const [name, link] of [['P1', 'member-Q2'], ['P2', 'member-Q2'], ['P2', 'P2-local-Q2'],
    ['P2', 'maps-Q2'], ['P1', 'decision-1-membership']]) {
    assert.deepEqual(run(name, v => hide(v, link)), conflict, link);
    assert.deepEqual(run(name, v => hide(v, link, true)), uncertain, link);
  }
  assert.deepEqual(run('P1', v => v.coverage.delete(search(ref('Entity', 'billing-knowledge'),
    ref('Promotion', 'P1'), term('claim', 'localCanonical')))), uncertain);
});

test('local membership is bijective, in the destination and internally rebound', () => {
  for (const mutate of [
    v => { spec(v, 'local-Q1').subject = statement('K2'); },
    v => { spec(v, 'local-Q2').predicate = term('claim-demo', 'usesInterface'); },
    v => { spec(v, 'local-Q2').object = ref('Contract', 'contract-8'); },
    v => { spec(v, 'local-K2').context = ref('Entity', 'billing-knowledge'); },
    v => { spec(v, 'maps-Q2').object = statement('Q1'); },
    v => { spec(v, 'P2-mode').object.name = 'referential'; },
    v => { spec(v, 'P2-local-Q2').object = ref('Statement', 'local-Q2', 'claim-demo', 'rdf'); },
    v => {
      const extra = structuredClone(resource(v, statement('P2-local-Q2')));
      extra.metadata.name = 'P2-local-Q3';
      extra.spec.object = statement('local-Q3');
      v.docs.push(extra);
    },
  ]) assert.deepEqual(run('P2', mutate), conflict);
  assert.deepEqual(run('P1', v => { spec(v, 'P1-mode').predicate = term('claim', 'localCanonical'); }), conflict);
  assert.equal(run('P2', (v, r) => { r.readTogether = false; }).permitted, false);
});

test('individually valid historical pins cannot substitute a different admitted revision', () => {
  assert.deepEqual(run('P2', v => {
    spec(v, 'pin-Q1-audit-knowledge-resourceRevision').object = '2';
    for (const b of v.bindings.filter(b => ['maps-Q1', 'decision-2-Q1', 'disclose-Q1'].includes(b.link.name)
        && b.side === 'object')) {
      b.revision = '2';
      assert.equal(checkPin(v, resource(v, b.link), b.side), 'satisfied');
    }
    for (const pin of v.actions[1].operation.basis) if (pin.endpoint.name === 'Q1') pin.revision = '2';
  }), conflict);
});

test('authority, time and the reviewed membership are local to each acceptance', () => {
  for (const mutate of [
    (v, r) => { r.authority = ref('Organization', 'audit-authority'); },
    (v, r) => { r.membership = ref('Decision', 'admit-1'); },
    (v, r) => { r.purpose = 'publication'; },
    (v, r) => { r.scope = 'all accounts'; },
    (v, r) => { r.instant = '2026-12-17T03:19:59Z'; },
    (v, r) => { r.instant = v.cutoff = '2026-12-18T00:00:00Z'; },
    v => { v.actions[0].operation.active = false; },
    v => { spec(v, 'P1-authorised').object = ref('Decision', 'decision-2'); },
    v => { spec(v, 'acceptance-1').subject = ref('Organization', 'audit-authority'); },
    v => { spec(v, 'acceptance-1-status').object.name = 'candidate'; },
    v => { spec(v, 'review-1-orders').object = statement('S-billing'); },
    v => { resource(v, ref('Decision', 'decision-1')).spec.commitment.authorisedScope = 'all'; },
    v => { resource(v, ref('Determination', 'review-1')).spec.commitment.outcome.name = 'disputed'; },
    v => { resource(v, ref('Promotion', 'P1')).spec.claim.purpose = 'publication'; },
    v => { v.actions[0].direct = false; },
  ]) assert.equal(run('P1', mutate).permitted, false);
});

test('an approved release needs current assurance and exact wording for the same identity', () => {
  function release(change = () => {}) {
    return run('P2', (v, r) => {
      v.actions[1].direct = false;
      r.disclosure = ref('Decision', 'disclose');
      change(v, r, v.release);
    });
  }
  assert.deepEqual(release(), { result: 'indeterminate', permitted: true });
  for (const mutate of [
    (v, r, d) => { d.until = r.instant; },
    (v, r, d) => { d.audience = ref('Organization', 'billing-authority'); },
    (v, r, d) => { d.purpose = 'publication'; },
    (v, r, d) => { d.assurances = []; },
    (v, r, d) => { d.assurances[0].until = r.instant; },
    (v, r, d) => { d.assurances[0].examined[0].revision = '2'; },
    (v, r, d) => { d.assurances[0].outcome.name = 'disputed'; },
    (v, r, d) => { d.reviewer.active = false; },
    v => { resource(v, ref('Entity', 'release')).spec.dcterms.description = 'Ledger reads Orders unconditionally.'; },
    v => hide(v, 'disclose-Q1'),
    v => hide(v, 'member-Q2', true),
    v => { spec(v, 'local-Q1').subject = statement('K2'); },
  ]) assert.equal(release(mutate).permitted, false);
});

test('a visible local conflict takes precedence over incomplete admission coverage', () => {
  assert.deepEqual(run('P2', v => {
    hide(v, 'member-Q2', true);
    spec(v, 'local-Q1').subject = statement('K2');
  }), conflict);
});

test('authority cannot choose among competing admissions or operation records', () => {
  for (const records of ['admissions', 'actions']) {
    assert.deepEqual(run('P2', v => {
      const duplicate = structuredClone(v[records][1]);
      duplicate.scope = 'Different scope';
      v[records].push(duplicate);
    }), conflict);
  }
});

test('referential use cannot also supply local membership and a grant cannot outlive its decision', () => {
  assert.deepEqual(run('P1', v => {
    const extra = structuredClone(resource(v, statement('P1-acceptance')));
    extra.metadata.name = 'unapproved-copy';
    extra.spec.predicate = term('claim', 'localCanonical');
    v.docs.push(extra);
  }), conflict);
  assert.equal(run('P2', (v, r) => {
    v.actions[1].operation.until = '2027-01-01T00:00:00Z';
    r.instant = v.cutoff = '2026-12-18T00:00:00Z';
  }).permitted, false);
  assert.deepEqual(run('P1', (v, r) => { r.instant = '2026-12-17T03:20:00Z'; }), allowed);
});

test('inline promotion and Claim links cannot contradict the governed Statements', () => {
  assert.deepEqual(run('P1', v => {
    resource(v, ref('Promotion', 'P1')).spec.claim.promotionMode = ref('Concept', 'materialised', 'claim');
  }), conflict);
  assert.deepEqual(run('P1', v => {
    resource(v, ref('Claim', 'claim-2')).spec.claim = { canonicalStatement: statement('K') };
  }), conflict);
});
