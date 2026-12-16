import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { key, readExample } from './memory-profile.js';
import { coverageKey, obligationKey, validateCommitments } from './commitment-profile.js';

const examples = new URL('../../commitment/examples/', import.meta.url);
const namespace = 'commitment-demo';
const prov = 'prov.chthonios.org/v1';
const commitment = 'commitment.chthonios.org/v1';
const context = 'context.chthonios.org/v1';
const skos = 'skos.chthonios.org/v1';
const reference = (apiVersion, kind, name) => ({ apiVersion, kind, namespace, name });
const qualified = (...parts) => key(reference(...parts));
const issuer = 'urn:example:orders';
const identity = id => [issuer, id];

function fixture() {
  return {
    docs: readExample([new URL('orders.yaml', examples)]),
    facts: JSON.parse(readFileSync(new URL('orders.json', examples), 'utf8')),
  };
}

test('one submission, three units', () => {
  const trigger = identity('submission:47');
  const retention = identity('retention');
  const completeness = identity('completeness');
  const notification = identity('notification');
  const retentionKeys = Array.from({ length: 500 }, (_, item) =>
    obligationKey(trigger, retention, [['item', identity(`item:${item}`)]]));
  const completenessKeys = [obligationKey(trigger, completeness, [['programme', identity('Orders')]])];
  const noticeKeys = ['Recipient', 'recipient'].map(recipient =>
    obligationKey(trigger, notification, [['recipient', identity(recipient)]]));

  assert.equal(new Set(retentionKeys).size, 500);
  assert.equal(completenessKeys.length, 1);
  assert.equal(new Set(noticeKeys).size, 2);

  const original = { ref: 'source', identity: trigger, revision: '1' };
  const duplicate = { ...original, ref: 'publication' };
  const requirement = { identity: retention, revision: '1' };
  const amendment = { ...requirement, revision: '2' };
  const item = [['item', identity('item:0')]];
  assert.equal(obligationKey(duplicate.identity, requirement.identity, item), retentionKeys[0]);
  assert.equal(obligationKey(original.identity, amendment.identity, item), retentionKeys[0]);
  assert.notEqual(obligationKey(identity('submission:48'), retention, item), retentionKeys[0]);
  assert.notEqual(obligationKey(['a:b', 'c'], retention, item), obligationKey(['a', 'b:c'], retention, item));
  assert.throws(() => obligationKey(trigger, retention, [...item, ...item]), /unit role/);
  assert.notEqual(
    coverageKey(retentionKeys[0], identity('undertaking'), 'performance', identity('attach:1')),
    coverageKey(retentionKeys[0], identity('undertaking'), 'performance', identity('attach:2')),
  );
});

test('a reference requires independent identity evidence', () => {
  const { docs, facts } = fixture();
  const reused = structuredClone(facts);
  const source = qualified(prov, 'Entity', 'orders-source');
  reused.bindings[source].identity[1] = 'recreated-orders-source';
  assert.throws(() => validateCommitments(docs, reused), /identity/);

  const missing = structuredClone(facts);
  delete missing.pins[qualified(context, 'Statement', 'plan-subject')];
  assert.throws(() => validateCommitments(docs, missing), /missing pin/);
});

test('Orders has a covered plan duty and an independently triggered placement duty', () => {
  const { docs, facts } = fixture();
  const profile = validateCommitments(docs, facts);
  const plan = qualified(commitment, 'Obligation', 'plan');
  const coverage = qualified(commitment, 'Coverage', 'secretariat-plan');
  assert.equal(profile.duties.size, 2);
  assert.equal(profile.links.get(plan).get('concerns')[0].spec.object.name, 'orders-source');
  assert.equal(profile.links.get(coverage).get('covers')[0].metadata.name, 'plan-secretariat');
  assert.equal(profile.links.get(plan).get('beneficiary')[0].spec.object.name, 'programme');
  assert.equal(profile.links.get(plan).get('governingAuthority')[0].spec.object.name, 'overseer');
  assert.equal(profile.links.get(plan).has('owedTo'), false);
  assert.equal(profile.links.get(qualified(commitment, 'Obligation', 'placement')).get('triggeredBy')[0]
    .spec.object.name, 'placement-request');
});

test('malformed records fail at the binding, graph, term or authority boundary', () => {
  const cases = [
    ['case-folded duplicate', /duplicate resource/, docs => {
      const duplicate = structuredClone(docs.find(doc => doc.metadata.name === 'orders-source'));
      duplicate.metadata.name = 'ORDERS-SOURCE';
      docs.push(duplicate);
    }],
    ['wrong graph parent', /wrong graph parent/, docs => {
      docs.find(doc => doc.metadata.name === 'plan-subject').metadata.annotations[
        'iac.chthonios.org/parent-resource'] = `${prov}/${namespace}/Entity/orders-source`;
    }],
    ['foreign concept scheme', /responsibility.*scheme/, docs => {
      docs.find(doc => doc.kind === 'Coverage').spec.commitment.responsibility = {
        apiVersion: skos, namespace: 'commitment', kind: 'Concept', name: 'independent',
      };
    }],
    ['wrong API group', /wrong API group/, docs => {
      docs.find(doc => doc.kind === 'Decision').apiVersion = prov;
    }],
    ['unestablished authority', /mandate authority/, (docs, facts) => {
      delete facts.mandates[qualified(prov, 'Plan', 'orders-mandate')];
    }],
    ['changed duty subject', /pin reference|duty subject/, docs => {
      docs.find(doc => doc.metadata.name === 'plan-subject').spec.object.name = 'placement-source';
    }],
    ['changed role order', /wrong unit role order/, (docs, facts) => {
      facts.records[qualified(commitment, 'Obligation', 'plan')].units[0].role = 'item';
    }],
    ['several triggers', /cardinality for triggeredBy/, (docs, facts) => {
      const trigger = docs.find(doc => doc.metadata.name === 'placement-trigger');
      trigger.spec.subject.name = 'plan';
      const status = docs.find(doc => doc.metadata.name === 'placement-trigger-status');
      const original = structuredClone(trigger);
      const originalStatus = structuredClone(status);
      original.metadata.name = 'placement-actual-trigger';
      original.spec.subject.name = 'placement';
      originalStatus.metadata.name = 'placement-actual-trigger-status';
      originalStatus.spec.subject.name = 'placement-actual-trigger';
      facts.pins[qualified(context, 'Statement', 'placement-actual-trigger')] =
        facts.pins[qualified(context, 'Statement', 'placement-trigger')];
      docs.push(original, originalStatus);
    }],
  ];
  for (const [description, error, edit] of cases) {
    const { docs, facts } = fixture();
    edit(docs, facts);
    assert.throws(() => validateCommitments(docs, facts), error, description);
  }
});

for (const [field, scalar] of [
  ['types', 'non-acceptance'],
  ['scopes', 'No Orders plan check'],
]) {
  test(`a scalar mandate ${field} field cannot authorise by substring`, () => {
    const { docs, facts } = fixture();
    facts.mandates[qualified(prov, 'Plan', 'orders-mandate')][0][field] = scalar;
    assert.throws(() => validateCommitments(docs, facts), /mandate authority/);
  });
}

test('an undertaking must use the scope its acceptance authorises', () => {
  const { docs, facts } = fixture();
  docs.find(doc => doc.kind === 'Commitment').spec.commitment.scopeTerms = 'Orders placement';
  assert.throws(() => validateCommitments(docs, facts), /acceptance scope mismatch/);
});

test('a correction can replace a duty key while preserving its original record', () => {
  const { docs, facts } = fixture();
  const plan = docs.find(doc => doc.kind === 'Obligation' && doc.metadata.name === 'plan');
  const previousKey = plan.spec.dcterms.identifier;
  const replacement = structuredClone(plan);
  replacement.metadata.name = 'corrected-plan';
  replacement.spec.owl.versionInfo = '2';
  const newKey = obligationKey(identity('placement-request'), identity('check-plan'),
    [['submission', identity('orders-source')]]);
  replacement.spec.dcterms.identifier = newKey;
  docs.push(replacement);
  const replacementRef = reference(commitment, 'Obligation', 'corrected-plan');
  const replacementId = key(replacementRef);
  facts.bindings[replacementId] = facts.pins[replacementId] = {
    identity: identity('plan'), ref: replacementRef, revision: '2',
  };
  const originalId = qualified(commitment, 'Obligation', 'plan');
  facts.records[replacementId] = {
    ...facts.records[originalId],
    units: [{ role: 'submission', link: reference(context, 'Statement', 'corrected-plan-subject') }],
  };
  for (const old of docs.filter(doc => doc.kind === 'Statement' && doc.spec.subject.name === 'plan' &&
    doc.spec.subject.kind === 'Obligation')) {
    const next = structuredClone(old);
    next.metadata.name = `corrected-${old.metadata.name}`;
    next.spec.subject = replacementRef;
    if (next.spec.predicate.name === 'triggeredBy') next.spec.object.name = 'placement-request';
    const oldStatus = docs.find(doc => doc.metadata.name === old.metadata.name + '-status');
    const nextStatus = structuredClone(oldStatus);
    nextStatus.metadata.name = next.metadata.name + '-status';
    nextStatus.spec.subject.name = next.metadata.name;
    facts.pins[qualified(context, 'Statement', next.metadata.name)] = facts.bindings[key(next.spec.object)];
    docs.push(next, nextStatus);
  }
  assert.throws(() => validateCommitments(docs, facts), /explicit correction/);

  facts.records[replacementId].previousKey = previousKey;
  const related = structuredClone(docs.find(doc => doc.metadata.name === 'plan-subject'));
  related.metadata.name = 'corrected-plan-replaces';
  related.spec.subject = replacementRef;
  related.spec.predicate.name = 'relatedDuty';
  related.spec.object = reference(commitment, 'Obligation', 'plan');
  const status = structuredClone(docs.find(doc => doc.metadata.name === 'plan-subject-status'));
  status.metadata.name = 'corrected-plan-replaces-status';
  status.spec.subject.name = 'corrected-plan-replaces';
  facts.pins[qualified(context, 'Statement', related.metadata.name)] = facts.bindings[originalId];
  docs.push(related, status);

  const profile = validateCommitments(docs, facts);
  assert.equal(profile.duties.get(previousKey), plan);
  assert.equal(profile.duties.get(newKey), replacement);
});
