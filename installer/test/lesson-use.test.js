import assert from 'node:assert/strict';
import test from 'node:test';
import { key } from './memory-profile.js';
import { checkPin } from './revision.js';
import { approval, approvalRequest, publicReply } from './lesson-approval.js';
import { lessonView, ref, reference, resource, same, search, term } from './lesson-formation.js';
import { usesOf } from './lesson-use.js';

const revision = ref('LessonRevision', 'L1');
const adoption = ref('Adoption', 'A1');
const graph = ref('Entity', 'billing');
const stmt = name => ref('Statement', name);
const link = (v, name) => resource(v, stmt(name));
const remove = (v, target) => { v.docs = v.docs.filter(d => !same(reference(d), target)); };
const uses = variant => usesOf(lessonView('use', variant), revision);
const normal = { result: 'satisfied', dependent: ['finding-82', 'provisional'],
  independent: ['finding-83'], unresolved: [] };

test('a lead differs from a finding based on L1 and a still pending proposal', () => {
  assert.deepEqual(uses(), normal);
  assert.deepEqual(uses('corroboration'), normal);
});

test('incomplete and missing accounts preserve the reported finding for investigation', () => {
  for (const target of [stmt('U1-adoption'), stmt('U1-reliance-82'), ref('AccountOfUse', 'U1')]) {
    const answer = uses(v => remove(v, target));
    assert.equal(answer.result, 'violated');
    assert.ok(answer.unresolved.includes('finding-82'));
  }
  const answer = uses('incomplete');
  assert.deepEqual(answer.unresolved, ['finding-84']);
  assert.deepEqual(answer.dependent, normal.dependent);
});

test('restricted pages cannot establish independence or complete the reverse search', () => {
  for (const mutate of [
    v => { v.use.coverage = 'partial'; },
    v => { v.coverage.set(key(ref('Entity', 'contract-proof-83')), 'partial'); },
    v => {
      remove(v, stmt('U2-investigation-83'));
      v.coverage.set(search(graph, ref('AccountOfUse', 'U2'), term('lesson', 'accountsFor')), 'partial');
    },
    v => { v.cutoff = '2026-12-03T10:00:00Z'; },
  ]) {
    const answer = uses(mutate);
    assert.equal(answer.result, 'indeterminate');
    assert.deepEqual(answer.independent, []);
  }
});

test('the reader must hold the protected Billing review grant', () => {
  for (const mutate of [v => { v.use.reader = ref('Organization', 'billing-team'); },
    v => { v.use.grant.active = false; }]) {
    assert.deepEqual(uses(mutate), { result: 'indeterminate', dependent: [], independent: [], unresolved: [] });
  }
});

test('a matching RDF name cannot stand in for a context finding', () => {
  assert.equal(uses(v => { link(v, 'reliance-82').spec.subject.apiVersion = 'rdf.chthonios.org/v1'; }).result, 'violated');
});

test('all six conduct relationships and the contrary account are checked independently', () => {
  for (const name of ['delivery-82', 'application-82', 'reliance-82', 'investigation-83',
    'rejection-82', 'challenge-82', 'review-disputes', 'U1-author', 'U1-work', 'U1-performer']) {
    assert.equal(uses(v => remove(v, stmt(name))).result, 'violated', name);
  }
  assert.equal(uses(v => { v.use.receipt.event = 'offer'; }).result, 'violated');
});

test('withdrawn permission prevents reliance without erasing an account or leaking it', () => {
  for (const clearance of ['suspended', 'pending']) {
    const v = lessonView('use');
    v.approval.clearance = clearance;
    const answer = approval(v, revision, adoption, approvalRequest(v, adoption));
    assert.equal(answer.permitted, false);
    assert.deepEqual(publicReply(answer), { status: 'pending' });
    assert.deepEqual(usesOf(v, revision), normal);
  }
});

test('the adoption, work and observation time must match the declared activity', () => {
  for (const mutate of [
    v => { link(v, 'U1-adoption').spec.object = ref('Adoption', 'orders-training'); },
    v => { link(v, 'U1-activity').spec.object = ref('Activity', 'check-83'); },
    v => { resource(v, ref('AccountOfUse', 'U2')).spec.lesson.observedAt = v.cutoff; },
    v => { link(v, 'U1-revision').spec.object = ref('LessonRevision', 'L2'); },
    v => { link(v, 'U1-work').spec.object = ref('Entity', 'work-83'); },
  ]) assert.equal(uses(mutate).result, 'violated');
});

test('individually valid new pins cannot substitute for a historical endpoint', () => {
  for (const [name, citation, side] of [['L1', 'reliance-82', 'object'], ['A1', 'U1-adoption', 'object'],
    ['finding-82', 'reliance-82', 'subject'], ['reliance-82', 'U1-reliance-82', 'object'],
    ['contract-proof-83', 'review-83-examined', 'object']]) {
    const v = lessonView('use');
    link(v, 'use-billing-' + name + '-v1-resourceIdentity').spec.object = 'replacement';
    for (const b of v.use.bindings) if (same(b.endpoint, link(v, citation).spec[side])) b.identity = 'replacement';
    assert.equal(checkPin(v, link(v, citation), side), 'satisfied', name);
    assert.equal(usesOf(v, revision).result, 'violated', name);
  }
});

test('independence requires verified evidence and a positive decision basis', () => {
  for (const mutate of [
    v => { v.use.contract.verified = false; },
    v => remove(v, stmt('finding-83-source')),
    v => remove(v, stmt('decision-83-relies')),
    v => remove(v, stmt('review-83-examined')),
    v => { resource(v, ref('Determination', 'review-83')).spec.commitment.outcome.name = 'insufficient'; },
    v => remove(v, ref('AccountOfUse', 'U2')),
  ]) {
    const answer = uses(mutate);
    assert.equal(answer.result, 'violated');
    assert.deepEqual(answer.independent, []);
    assert.ok(answer.unresolved.includes('finding-83'));
  }
});

test('sorting and resolution ignore link, page and case order', () => {
  const v = lessonView('use', 'reversed');
  v.use.findings.reverse();
  link(v, 'reliance-82').spec.subject.name = 'FINDING-82';
  link(v, 'U1-reliance-82').spec.object.name = 'RELIANCE-82';
  assert.deepEqual(usesOf(v, ref('LessonRevision', 'l1')), normal);
});

test('a missing review record cannot turn a prior decision into a pending proposal', () => {
  assert.deepEqual(uses(v => { delete v.use.findings[0].review; }).unresolved, ['finding-82']);
});

test('a cutoff beyond the exported pages does not prove the absence of later reliance', () => {
  const answer = uses(v => { v.cutoff = '2026-12-10T00:00:00Z'; });
  assert.equal(answer.result, 'indeterminate');
  assert.deepEqual(answer.independent, []);
});

test('a missing protected entry cannot silently drop a visible investigation', () => {
  const answer = uses(v => { v.use.findings.splice(1, 1); });
  assert.deepEqual(answer.unresolved, ['finding-83']);
  assert.equal(answer.result, 'violated');
});

test('a forked decision basis and a late account do not support a prior decision', () => {
  for (const mutate of [
    v => { link(v, 'decision-83-relies').spec.object = ref('Determination', 'review-82'); },
    v => {
      const report = v.use.findings[1].accounts[0];
      const doc = resource(v, report.record.endpoint);
      report.fields.recordedAt = doc.spec.lesson.recordedAt = doc.spec.prov.generatedAtTime = v.cutoff;
    },
  ]) assert.deepEqual(uses(mutate).unresolved, ['finding-83']);
});

test('verified contract text and the reviewed reader must still match', () => {
  for (const mutate of [
    v => { resource(v, ref('Entity', 'contract-proof-83')).spec.dcterms.title = 'Different contract'; },
    v => { v.use.contract.reader = v.use.findings[0].subject; },
  ]) assert.deepEqual(uses(mutate).unresolved, ['finding-83']);
});

test('a duplicate protected finding does not count twice or select evidence by input order', () => {
  const answer = uses(v => { v.use.findings.push(structuredClone(v.use.findings[1])); });
  assert.equal(answer.result, 'violated');
  assert.deepEqual(answer.independent, []);
  assert.deepEqual(answer.unresolved, ['finding-83']);
});

for (const name of ['review-account', 'delivery-account']) {
  test('a visible ' + name + ' needs its own protected record for finding 82', () => {
    const answer = uses(v => {
      const finding = v.use.findings[0];
      finding.accounts = finding.accounts.filter(a => !same(a.record.endpoint, ref('AccountOfUse', name)));
    });
    assert.deepEqual(answer, { result: 'violated', dependent: ['provisional'],
      independent: ['finding-83'], unresolved: ['finding-82'] });
  });
}

test('reverse accountsFor still finds an unrecorded reviewer without its revision edge', () => {
  const answer = uses(v => {
    remove(v, stmt('review-account-revision'));
    const finding = v.use.findings[0];
    finding.accounts = finding.accounts.filter(a => a.fields.perspective !== 'review');
  });
  assert.deepEqual(answer.unresolved, ['finding-82']);
});

test('a visible account cannot select among duplicate protected records', () => {
  const answer = uses(v => {
    const accounts = v.use.findings[0].accounts;
    accounts.push(structuredClone(accounts.find(a => a.fields.perspective === 'delivery')));
  });
  assert.deepEqual(answer.unresolved, ['finding-82']);
});

test('a visible reviewer can still be traced by activity if its finding link is missing', () => {
  const answer = uses(v => {
    remove(v, stmt('review-account-finding'));
    const finding = v.use.findings[0];
    finding.accounts = finding.accounts.filter(a => a.fields.perspective !== 'review');
  });
  assert.deepEqual(answer.unresolved, ['finding-82']);
});

test('an inline adoption cannot change the binding of a use account', () => {
  const answer = uses(v => {
    resource(v, ref('AccountOfUse', 'U1')).spec.lesson.underAdoption = ref('Adoption', 'orders-training');
  });
  assert.equal(answer.result, 'violated');
});
