import assert from 'node:assert/strict';
import test from 'node:test';
import { key } from './memory-profile.js';
import { checkPin } from './revision.js';
import { lessonView, links, ref, reference, resource, same, search, term } from './lesson-formation.js';
import { approval, approvalRequest, expectations, publicReply } from './lesson-approval.js';

const L1 = ref('LessonRevision', 'L1');
const A1 = ref('Adoption', 'A1');
const internal = ref('Adoption', 'orders-training');
const knowledge = ref('Entity', 'knowledge');
const entity = ref('Entity', 'brief-1');
const statement = name => ref('Statement', name);
const stmt = (v, name) => resource(v, statement(name));
const expected = {
  delivery: 'brief-1', audience: 'Billing', use: 'Identify indirect readers.',
  technique: 'Use a matching alias as evidence of an indirect reader.',
  conditions: 'Eligible reviewed mappings.', limitations: 'Assumes unique aliases.',
  from: '2026-12-02T10:00:00Z', until: '2027-01-01T00:00:00Z',
  alternative: 'Independent contract tracing.'
};
const read = (v, adoption = A1, request = approvalRequest(v, adoption)) => approval(v, L1, adoption, request);
function blocked(mutate) {
  const v = lessonView('approval');
  const request = approvalRequest(v, A1);
  mutate(v, request);
  const answer = read(v, A1, request);
  assert.equal(answer.permitted, false, String(mutate));
  assert.equal(answer.delivery, null);
  return answer.result;
}

test('only the approved expression travels, with or without later corroboration', () => {
  const initial = lessonView('approval');
  const later = lessonView('approval', 'corroboration');
  assert.ok(stmt(later, 'C4-support'));
  for (const target of [L1, A1]) assert.deepEqual(resource(later, target), resource(initial, target));
  const basis = v => links(v, knowledge, L1, term('lesson', 'synthesisedFrom')).map(reference);
  assert.deepEqual(basis(later), [statement('L1-C1'), statement('L1-C2')]);
  assert.deepEqual(basis(initial), basis(later));
  resource(initial, entity).metadata.annotations = { private: 'confidential' };
  for (const view of [initial, later, lessonView('approval', 'reversed')]) {
    assert.deepEqual(read(view), { result: 'satisfied', permitted: true, delivery: expected });
  }
});

test('formation closure includes empty procedure and predecessor searches and named links', () => {
  for (const variant of ['interpretation', 'overlap', 'procedure']) {
    const v = lessonView('approval', variant);
    assert.equal(read(v).result, 'violated', variant);
  }
  for (const mutate of [
    v => { stmt(v, 'L1-C1').metadata.name = 'same-endpoints'; },
    v => { resource(v, L1).spec.lesson.applicability = 'Any mapping.'; },
    v => { stmt(v, 'endorse-1-address-1').spec.object = statement('L1-C2'); },
    v => { v.approval.formation.links.pop(); },
  ]) assert.equal(blocked(mutate), 'violated');
  assert.equal(blocked(v => v.coverage.set(search(knowledge, L1, term('lesson', 'structuredGuidance')), 'partial')),
    'indeterminate');
});

test('individually valid historical pins must agree with the original decision inputs', () => {
  for (const name of ['A1-revision', 'endorse-1-address-1', 'L1-C1']) {
    blocked(v => {
      const link = stmt(v, name);
      const pin = stmt(v, name + '-object').spec.object;
      const identity = links(v, link.spec.context, pin, ref('DatatypeProperty', 'resourceIdentity', 'context'))[0];
      identity.spec.object = 'replacement';
      for (const binding of v.bindings) {
        const edge = stmt(v, binding.link.name + '-' + binding.side);
        if (edge && same(edge.spec.object, pin)) binding.identity = 'replacement';
      }
      assert.equal(checkPin(v, link, 'object'), 'satisfied');
    });
  }
  blocked(v => { v.bindings.find(b => same(b.link, statement('endorse-1-address-1'))).recordedAt = v.cutoff; });
});

test('each mandate and disposition must apply to its own record, graph and scope', () => {
  for (const mutate of [
    v => { stmt(v, 'approve-1-actor').spec.object = ref('Person', 'curator'); },
    v => { stmt(v, 'release-1-address-0').spec.object = L1; },
    v => { stmt(v, 'approve-1-relies').spec.object = ref('Decision', 'release-1'); },
    v => { resource(v, ref('Decision', 'endorse-1')).spec.commitment.authorisedScope = 'Any use'; },
    v => { v.owners.set(key(ref('Entity', 'class')), ref('Organization', 'orders-team')); },
    v => { stmt(v, 'A1-revision').spec.object = ref('Lesson', 'L'); },
    v => { v.docs.splice(v.docs.indexOf(resource(v, L1)), 1); },
    v => { v.approval.mandates = v.approval.mandates.filter(m => m.role !== 'authorisedBy'); },
    v => { resource(v, A1).spec.lesson.successionTerms = 'Automatically adopt all revisions'; },
  ]) blocked(mutate);
});

test('offering guidance gives no transferable or continuing right to delivery', () => {
  for (const mutate of [
    (v, r) => { r.audience = 'Sales'; },
    (v, r) => { r.use = 'Onboarding'; },
    (v, r) => { r.actor = r.grants.operation.actor = ref('Person', 'Jo'); },
    (v, r) => { r.target.identity = r.grants.operation.target.identity = 'another'; },
    (v, r) => { delete r.grants.operation; },
    v => { delete v.approval.applications[0].grant; },
    v => { v.approval.release.active = false; },
    v => { resource(v, entity).spec.dcterms.description = 'All aliases prove a reader.'; },
    v => { v.approval.current.skill = 'new tracing algorithm'; },
  ]) blocked(mutate);
  const v = lessonView('approval');
  const offered = approvalRequest(v, A1);
  v.approval.current.budget++;
  assert.deepEqual(read(v, A1, offered).delivery, expected);
  v.cutoff = expected.until;
  assert.equal(read(v, A1, offered).permitted, false);
  assert.equal(read(v).permitted, false);
});

test('delegate only the specialist question, never missing evidence or permission', () => {
  const v = lessonView('approval');
  v.approval.judgement = 'indeterminate';
  assert.deepEqual(read(v), { result: 'indeterminate', permitted: true, delivery: expected });
  const request = approvalRequest(v, A1);
  request.delegate = false;
  assert.equal(read(v, A1, request).permitted, false);
  v.coverage.delete(key(statement('L1-C1')));
  assert.equal(read(v).permitted, false);
  for (const mutate of [
    (v, r) => { delete r.grants.reviewer; },
    v => { resource(v, ref('Determination', 'assess-1')).spec.commitment.outcome.name = 'disputed'; },
    v => { v.approval.judgement = 'violated'; },
    v => { v.approval.reviewer.active = false; },
  ]) blocked(mutate);
});

test('private suspension and pending review have identical recipient results', () => {
  const v = lessonView('approval');
  v.approval.clearance = 'pending';
  const pending = publicReply(read(v));
  assert.deepEqual(pending, { status: 'pending' });
  v.approval.clearance = 'suspended';
  assert.deepEqual(publicReply(read(v)), pending);
});

test('separate organisation has a direct read for its own use only', () => {
  const v = lessonView('approval');
  v.approval.release.active = false;
  assert.equal(read(v).permitted, false);
  const result = read(v, internal);
  assert.equal(result.permitted, true);
  assert.equal(result.delivery.technique, expected.technique);
  assert.equal(result.delivery.use, 'Train Orders reviewers.');
  assert.equal(read(v, internal, approvalRequest(v, A1)).permitted, false);
});

const level = name => ref('Concept', name, 'lesson');
function addExtension(v) {
  const local = ref('Concept', 'tracing');
  const scheme = ref('ConceptScheme', 'review-levels');
  for (const target of [scheme, local]) {
    const { apiVersion, kind, name, namespace } = target;
    v.terms.push({ apiVersion, kind, metadata: { name, namespace },
      spec: { skos: kind === 'Concept' ? { inScheme: scheme, broader: level('mandatory') } : {} } });
    v.coverage.set(key(target), 'complete');
  }
  stmt(v, 'A1-level').spec.object = local;
  v.approval.applications[0].level = local;
  return { local, scheme };
}

test('standalone expectations require verified extension and core schemes', () => {
  const v = lessonView('approval');
  const { local, scheme } = addExtension(v);
  assert.deepEqual(expectations(v, [local]), ['proof']);
  v.coverage.delete(key(scheme));
  assert.equal(expectations(v, [local]), null);
  assert.equal(read(v).result, 'indeterminate');
  v.coverage.set(key(scheme), 'complete');
  const core = ref('ConceptScheme', 'AdoptionLevelScheme', 'lesson');
  v.coverage.delete(key(core));
  assert.equal(expectations(v, [level('mandatory')]), null);
  assert.equal(expectations(v, [local]), null);
});

test('mandatory checks survive discretionary ranking and require authorised proof', () => {
  const v = lessonView('approval');
  const names = ['informative', 'recommended', 'required-consideration', 'presumptive', 'mandatory'];
  const levels = names.map(level);
  assert.deepEqual(expectations(v, levels), ['proof', 'disposition', 'justify departure', 'prefer', 'consult']);
  assert.deepEqual(expectations(v, levels.reverse()), expectations(v, names.map(level)));
  const { local } = addExtension(v);
  assert.equal(read(v).permitted, true);
  assert.deepEqual(expectations(v, [local]), ['proof']);
  v.terms.at(-1).spec.skos.broader = [level('mandatory'), level('recommended')];
  assert.equal(read(v).permitted, false);
  blocked(v => { stmt(v, 'A1-level').spec.object = level('recommended'); });
});

test('only the relevant grant authorises each adoption, including after an offer', () => {
  const v = lessonView('approval');
  const request = approvalRequest(v, A1);
  v.approval.mandates = v.approval.mandates.filter(m => m.record.endpoint.name !== 'approve-training');
  assert.equal(read(v, internal).permitted, false);
  assert.equal(read(v, A1, request).permitted, true);
  v.approval.applications[0].grant.active = false;
  assert.equal(read(v, A1, request).permitted, false);
});

test('an operation request cannot choose its own delegation policy', () => {
  const v = lessonView('approval');
  v.approval.judgement = 'indeterminate';
  const request = approvalRequest(v, A1);
  v.approval.delegate = false;
  assert.equal(read(v, A1, request).permitted, false);
});

test('a fully pinned new procedure cannot inherit an earlier endorsement', () => {
  const v = lessonView('approval', 'procedure');
  const procedure = stmt(v, 'late-procedure-link');
  assert.equal(checkPin(v, procedure, 'object'), 'satisfied');
  assert.equal(checkPin(v, procedure, 'subject'), 'satisfied');
  assert.equal(read(v).permitted, false);
  blocked(v => {
    const grant = v.approval.mandates.find(g => g.role === 'endorsedBy');
    grant.decidedAt = '2026-12-02T08:00:00Z';
    resource(v, grant.record.endpoint).spec.commitment.decidedAt = grant.decidedAt;
  });
});

test('case-fold qualified names, never the opaque identity', () => {
  const v = lessonView('approval');
  const request = approvalRequest(v, A1);
  request.target.endpoint.name = 'l1';
  request.grants.operation.actor.name = 'BILLING-TEAM';
  assert.equal(approval(v, ref('LessonRevision', 'l1'), ref('Adoption', 'a1'), request).permitted, true);
  request.target.identity = request.target.identity.toLowerCase();
  assert.equal(read(v, A1, request).permitted, false);
});

test('conflicting or incomplete level evidence cannot turn a requirement into advice', () => {
  const v = lessonView('approval');
  const level = stmt(v, 'A1-level');
  const copy = structuredClone(level);
  copy.metadata.name = 'second-level';
  copy.spec.object = ref('Concept', 'recommended', 'lesson');
  v.docs.push(copy);
  assert.equal(read(v).result, 'violated');
  v.docs.pop();
  v.coverage.delete(key(level.spec.object));
  assert.equal(read(v).result, 'indeterminate');
});

test('changes to alternative authority or the exact release interval block disclosure', () => {
  for (const mutate of [
    v => { v.approval.applications[0].alternative = 'Unverified reports.'; },
    v => { resource(v, ref('Plan', 'A1-policy')).spec.dcterms.title = 'Alias evidence only.'; },
    v => { v.approval.release.adoption.identity = 'replacement'; },
    v => {
      v.approval.release.payload.until = v.cutoff;
      resource(v, entity).spec.dcterms.valid = expected.from + '/' + v.cutoff;
    },
    v => { v.approval.determination.until = v.cutoff; },
    v => { v.approval.reviewer.until = v.cutoff; },
    v => { v.approval.applications[0].grant.until = v.cutoff; },
  ]) blocked(mutate);
});

test('an Orders grant to the same revision cannot be replayed for Billing', () => {
  const v = lessonView('approval');
  const [billing, training] = v.approval.applications;
  billing.grant = structuredClone(training.grant);
  assert.equal(read(v).permitted, false);
});

test('Commitment classifications must resolve in their own schemes', () => {
  for (const name of ['disposition', 'independent', 'satisfied']) {
    blocked(v => {
      const term = v.terms.find(t => same(reference(t), ref('Concept', name, 'commitment')));
      term.spec.skos.inScheme = ref('ConceptScheme', 'EffectTypeScheme', 'commitment');
    });
  }
});

test('withheld Decision targets and missing actor records block use', () => {
  blocked(v => { v.coverage.delete(key(v.approval.applications[0].grant.actor)); });
  blocked(v => { v.coverage.delete(key(statement('approve-1-address-1'))); });
});

test('a later origin assessment cannot fill a gap at endorsement', () => {
  blocked(v => { v.formation.assessments[0].recordedAt = v.cutoff; });
  blocked(v => { v.bindings.find(b => same(b.link, statement('source-link'))).recordedAt = v.cutoff; });
});

test('repeated verification of the same identity cannot make the decision depend on page order', () => {
  const v = lessonView('approval');
  const verified = v.bindings.find(b => same(b.link, statement('endorse-1-address-1')));
  v.bindings.unshift({ ...verified, recordedAt: v.cutoff });
  assert.equal(read(v).permitted, true);
  v.bindings.reverse();
  assert.equal(read(v).permitted, true);
});

test('a recreated concept keeps its name and scheme but cannot inherit the endorsement', () => {
  for (const [field, property, value] of [['identity', 'resourceIdentity', 'replacement'],
    ['revision', 'resourceRevision', '2']]) {
    const v = lessonView('approval');
    const link = stmt(v, 'L1-technique');
    const original = link.spec.object;
    const concept = v.terms.find(t => same(reference(t), original));
    assert.ok(same(concept.spec.skos.inScheme, ref('ConceptScheme', 'LessonTypeScheme', 'lesson')));
    assert.equal(checkPin(v, link, 'object'), 'satisfied');
    const pin = stmt(v, 'L1-technique-object').spec.object;
    links(v, knowledge, pin, ref('DatatypeProperty', property, 'context'))[0].spec.object = value;
    v.bindings.find(b => same(b.link, reference(link)) && b.side === 'object')[field] = value;
    assert.equal(checkPin(v, link, 'object'), 'satisfied');
    assert.deepEqual(read(v), { result: 'violated', permitted: false, delivery: null });
  }
});

test('approved levels accept direct and extension scheme memberships in arrays', () => {
  const v = lessonView('approval');
  const core = v.terms.find(t => same(reference(t), level('mandatory'))).spec.skos;
  core.inScheme = [ref('ConceptScheme', 'other'), core.inScheme];
  assert.deepEqual(expectations(v, [level('mandatory')]), ['proof']);
  assert.equal(read(v).permitted, true);
  const { local, scheme } = addExtension(v);
  v.terms.at(-1).spec.skos.inScheme = [ref('ConceptScheme', 'other'), scheme];
  assert.deepEqual(expectations(v, [local]), ['proof']);
  assert.equal(read(v).permitted, true);
  v.terms.at(-1).spec.skos.broader = [level('mandatory'), level('recommended')];
  assert.equal(expectations(v, [local]), null);
  assert.equal(read(v).permitted, false);
});

test('an inline adoption level cannot weaken a mandatory Statement', () => {
  blocked(v => { resource(v, A1).spec.lesson.adoptionLevel = level('recommended'); });
});
