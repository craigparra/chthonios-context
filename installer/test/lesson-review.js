// Authorised, read-only replay. The adapter supplies complete historical
// evidence, including grants at the time of each act. A notice is never proof.
import { isDeepStrictEqual as equal } from 'node:util';
import { coverageKey, obligationKey } from './commitment-profile.js';
import { evaluate, readProfile } from './graph-profile.js';
import { key } from './memory-profile.js';
import { approval, approvalRequest, publicReply, samePin } from './lesson-approval.js';
import { audit, ref, reference, resource, same, search, term } from './lesson-formation.js';
import { usesOf } from './lesson-use.js';

const submission = readProfile('lesson-contribution');
const commitment = name => term('commitment', name);
const concept = name => ref('Concept', name, 'commitment');
const lesson = name => term('lesson', name);
const prov = name => term('prov', name);
const id = pin => [pin.issuer, pin.identity];
const before = (a, b) => Date.parse(a) <= Date.parse(b);
const known = (v, record) => before(record?.recordedAt, v.cutoff);
const current = (grant, time) => grant?.active === true && before(grant.from, time) &&
  Date.parse(time) < Date.parse(grant.until);
const billing = v => v.use.owners[0].graph;
const original = v => v.approval.applications.find(app => samePin(app.record, v.use.adoption));
const sorted = refs => refs.map(r => r.name).sort();
const one = values => values.length === 1 ? values[0] : undefined;

function snapshot(input, request) {
  const { actor, cutoff } = request;
  if (!input.challenge || !same(actor, input.use.reader) || !current(input.use.grant, input.cutoff) ||
    !before(input.use.cutoff, cutoff) || !before(cutoff, input.cutoff)) return;
  return { ...input, cutoff, bindings: [...input.bindings].sort((a, b) =>
    Date.parse(a.recordedAt) - Date.parse(b.recordedAt)) };
}

// Compare the named links against the independent act, including the
// earliest point at which each endpoint's history could support that act.
function edges(a, graph, subject, predicate, targets, when) {
  const expected = [targets].flat();
  const found = a.asserted(graph, subject, predicate, expected.map(t => t.endpoint));
  for (const link of found) {
    a.covered(key(reference(link)));
    const binding = a.pin(link);
    a.check(samePin(binding, expected.find(t => same(t.endpoint, link.spec.object))) &&
      before(binding.recordedAt, when));
  }
  return found;
}

function record(v, a, graph, fact, links, when = fact.recordedAt) {
  const target = fact.record.endpoint;
  const doc = a.resolve(target);
  a.check(known(v, fact) && before(when, fact.recordedAt) &&
    doc?.spec.prov?.generatedAtTime === when && equal(doc?.spec.commitment, fact.fields));
  for (const [name, objects] of Object.entries(links)) {
    const found = edges(a, graph, target, commitment(name), objects, when);
    // Terminal Effects may never be cited by a later record. Verify the
    // subject of every consequential link against the protected history.
    if (target.kind === 'Effect') {
      for (const link of found) {
        const binding = a.pin(link, 'subject');
        a.check(samePin(binding, fact.record) && before(binding.recordedAt, when));
      }
    }
  }
  return doc;
}

function decision(v, a, act, person, addresses, reliesOn, after, type = 'disposition') {
  const { fields, grant } = act;
  const time = fields.decidedAt;
  a.check(same(fields.decisionType, concept(type)) && before(after, time) && current(grant, time) &&
    samePin(grant.actor, person) && samePin(grant.authority, v.use.policy) && grant.scope === fields.authorisedScope);
  record(v, a, billing(v), act, { actor: person, authorityBasis: v.use.policy, addresses,
    ...(reliesOn ? { reliesOn } : {}) }, time);
}

function assessment(v, a, fact, assessor, assesses, examined, after, through, outcome = 'satisfied') {
  const { fields, grant } = fact;
  const time = fields.assessedAt;
  a.check(before(after, time) && before(fact.recordedAt, through) && current(grant, time) &&
    current(grant, through) && samePin(grant.actor, assessor) && samePin(grant.target, assesses) &&
    samePin(grant.criterion, v.use.criterion) && grant.basis.length === examined.length &&
    examined.every(input => grant.basis.some(item => samePin(item, input))) && same(fields.outcome, concept(outcome)));
  record(v, a, billing(v), fact, { assessor, assesses, criterion: v.use.criterion, examined }, time);
}

function effect(v, a, graph, fact, affects, appliesRule, supportedBy, after, disposition) {
  const { effectiveFrom, effectiveUntil, effectType } = fact.fields;
  a.check(same(fact.record.endpoint, ref('Effect', fact.record.endpoint.name)) &&
    (!disposition || current(disposition.grant, effectiveFrom)) &&
    before(after, effectiveFrom) && before(effectiveFrom, v.cutoff) &&
    (!effectiveUntil || Date.parse(v.cutoff) < Date.parse(effectiveUntil)) &&
    same(effectType, concept(disposition ? 'discharge' : 'amend')));
  record(v, a, graph, fact, { affects, appliesRule, supportedBy,
    ...(disposition ? { followsDecision: disposition.record } : {}) }, effectiveFrom);
}

function coveredDuty(v, a, duty, placement, triggeredBy, arisesUnder, concerns, participant) {
  const { undertaking, acceptance, coverage } = placement;
  const graph = billing(v);
  const identifier = obligationKey(id(triggeredBy), id(arisesUnder), [['subject', id(concerns)]]);
  const doc = record(v, a, graph, duty, { triggeredBy, arisesUnder, concerns });
  a.check(doc?.spec.dcterms?.identifier === identifier && duty.identifier === identifier &&
    samePin(participant, placement.participant) && undertaking.fields.scopeTerms === acceptance.grant.scope &&
    before(undertaking.fields.intakeFrom, coverage.recordedAt) &&
    Date.parse(coverage.recordedAt) < Date.parse(undertaking.fields.intakeUntil));
  decision(v, a, acceptance, participant, [undertaking.record, duty.record], null, duty.recordedAt, 'acceptance');
  record(v, a, graph, undertaking, { participant, acceptedByDecision: acceptance.record,
    underMandate: v.use.policy, includesItem: duty.record });
  record(v, a, graph, coverage, { undertaking: undertaking.record, covers: duty.record, attachmentBasis: acceptance.record });
  a.check(before(acceptance.recordedAt, coverage.recordedAt) && before(undertaking.recordedAt, coverage.recordedAt) &&
    same(coverage.fields.responsibility, concept('performance')) && coverage.fields.attachmentKey ===
      coverageKey(identifier, id(undertaking.record), 'performance', id(acceptance.record)));
}

// Walk backwards from the disputed assertion, then use the protected
// account/decision query. Do not treat every observation as a formation input.
function trace(v, assertion) {
  const f = v.challenge.conflict;
  if (!same(f.assertion.endpoint, assertion)) return;
  const a = audit(v);
  const incoming = (name, object) => v.docs.filter(d => same(reference(d), ref('Statement', d.metadata.name)) &&
    same(d.spec.predicate, lesson(name)) && same(d.spec.object, object));
  const basis = v.approval.formation.links;
  const contributions = [];
  for (const link of incoming('observation', assertion)) {
    const { subject, context } = link.spec;
    if (!same(context, v.formation.orders.graph)) continue;
    const observed = a.pin(link);
    a.check(samePin(observed, f.assertion));
    for (const input of incoming('synthesisedFrom', subject)) {
      if (!same(input.spec.subject, v.use.revision.endpoint)) continue;
      a.check(basis.some(item => same(item.record.endpoint, reference(input)) && samePin(item.input, a.pin(input))));
      contributions.push(subject);
    }
  }
  const adoptions = incoming('adoptsRevision', v.use.revision.endpoint);
  a.check(contributions.length && adoptions.length === v.approval.applications.length);
  for (const app of v.approval.applications) {
    const link = one(adoptions.filter(d => same(d.spec.context, app.graph) && same(d.spec.subject, app.record.endpoint)));
    a.check(link && samePin(a.pin(link, 'subject'), app.record) && samePin(a.pin(link), v.use.revision));
  }
  if (a.result() !== 'satisfied') return;
  const uses = usesOf(v, v.use.revision.endpoint);
  if (uses.result !== 'satisfied') return;
  const findings = names => v.use.findings.filter(f => names.some(name => same(f.record.endpoint, ref('Statement', name))));
  const affected = findings(uses.dependent);
  return { contributions, adoptions: adoptions.map(d => d.spec.subject),
    dependent: affected.filter(f => f.review), proposals: affected.filter(f => !f.review),
    independent: findings(uses.independent) };
}

export function impactOf(input, request, assertion) {
  const v = snapshot(input, request);
  const impact = v && trace(v, assertion);
  if (!impact) return null;
  const names = findings => sorted(findings.map(f => f.record.endpoint));
  return { contributions: sorted(impact.contributions), revisions: [v.use.revision.endpoint.name],
    adoptions: sorted(impact.adoptions), dependent: names(impact.dependent),
    independent: names(impact.independent), proposals: names(impact.proposals) };
}

function suspended(v) {
  const { suspension } = v.challenge;
  return known(v, suspension) && before(suspension.fields.effectiveFrom, v.cutoff);
}

function pendingClearance(v) {
  return v.challenge.pendingReview || known(v, v.challenge.verified) || suspended(v);
}

function challenge(v, a) {
  const { conflict: f, rule, verified, suspension } = v.challenge;
  const scope = v.use.owners[0];
  const subject = f.record.endpoint;
  const when = f.fields.submittedAt;
  const coverage = new Map(v.coverage);
  for (const { predicate, minimum } of submission.links) {
    const lookup = search(scope.graph, subject, predicate);
    if (!minimum && !coverage.has(lookup) && v.challenge.coverage === 'complete') coverage.set(lookup, 'complete');
  }
  a.include(evaluate(submission, subject, { ...v, coverage, owning: scope }).result);
  const doc = a.resolve(subject);
  const mapping = a.resolve(f.source.endpoint);
  a.check(equal(doc?.spec.lesson, f.fields) && doc.spec.prov?.generatedAtTime === when &&
    before(v.use.cutoff, when) && before(when, f.recordedAt) && same(scope.owner, f.contributor.endpoint) &&
    f.alias === v.use.field.endpoint.name && f.originalNamespace !== f.namespace && f.field !== f.alias &&
    mapping?.spec.dcterms?.title === 'In ' + f.namespace + ' the alias ' + f.alias + ' denotes ' + f.field + '.');
  if (!f.graph) return a.include('indeterminate');
  a.check(same(f.graph.endpoint, scope.graph));
  for (const [predicate, input] of [[lesson('inGraph'), f.graph], [lesson('contributor'), f.contributor],
    [prov('wasAttributedTo'), f.contributor],
    [lesson('sourceOccurrence'), f.occurrence], [lesson('source'), f.source], [lesson('authorityBasis'), f.authority],
    [lesson('evidence'), f.source]]) edges(a, scope.graph, subject, predicate, input, when);
  edges(a, scope.graph, f.occurrence.endpoint, prov('used'), f.source, when);
  const contests = edges(a, scope.graph, subject, lesson('challenges'), [f.assertion, v.use.revision], when);
  for (const link of contests) {
    const target = same(link.spec.object, f.assertion.endpoint) ? f.contest : f.challenge;
    a.check(same(reference(link), target.endpoint) && samePin(a.pin(link, 'subject'), f.record));
  }
  const graph = original(v).graph;
  record(v, a, graph, rule, { governedBy: v.use.policy });
  assessment(v, a, verified, v.use.assessor, f.contest, [f.assertion, f.source],
    f.recordedAt, suspension.fields.effectiveFrom, 'unsatisfied');
  effect(v, a, graph, suspension, v.use.adoption, rule.record, [verified.record, f.challenge],
    verified.recordedAt);
}

function contract(v, a, proof, finding, assessment, through) {
  a.check(proof?.verified === true && samePin(proof.reader, finding.subject) && samePin(proof.field, v.use.field) &&
    before(v.challenge.suspension.recordedAt, proof.verifiedAt) && before(proof.verifiedAt, assessment.fields.assessedAt) &&
    Date.parse(through) < Date.parse(proof.until) && !proof.disputed &&
    a.resolve(proof.record.endpoint)?.spec.dcterms?.title === proof.text);
}

// Each disposition is evaluated on its own evidence. Delaying a successor
// review has no bearing on certification of the unrelated pending finding.
function reviewed(v, finding) {
  const { assignment, independent, reassess, reaffirm, closeReview, reviewDuty, rule } = v.challenge;
  if (!known(v, closeReview) || !known(v, reaffirm) || !known(v, reassess) || !independent) return false;
  const a = audit(v);
  const { participant, coverage } = assignment;
  contract(v, a, independent, finding, reassess, closeReview.recordedAt);
  assessment(v, a, reassess, participant, finding.record, [independent.record],
    coverage.recordedAt, reaffirm.fields.decidedAt);
  a.check(current(reassess.grant, closeReview.fields.effectiveFrom));
  decision(v, a, reaffirm, participant, [finding.review.decision, reviewDuty.record],
    reassess.record, reassess.recordedAt);
  effect(v, a, billing(v), closeReview, reviewDuty.record, rule.record, [reaffirm.record], reaffirm.recordedAt, reaffirm);
  return a.result() === 'satisfied';
}

// The mandate permits contract tracing even while alias proof is suspended.
// Compare the operation grant with the original authorised scope, not with a
// request assembled from the grant itself.
function issuedForBilling(v, prior) {
  const { grant } = prior;
  const { basis, criterion, purpose } = v.approval;
  return same(grant?.actor, v.use.owners[0].owner) && samePin(grant.adoption, v.use.adoption) &&
    grant.audience === prior.audience && grant.use === prior.terms.purpose && grant.purpose === purpose &&
    samePin(grant.target, v.use.revision) && samePin(grant.criterion, criterion) &&
    grant.basis?.length === basis.length && basis.every(t => grant.basis.some(b => samePin(b, t)));
}

function certification(v, finding) {
  const { placement, billingDuty, alternative, proof, fresh, certificate, disposition, discharge } = v.challenge;
  const { policy, criterion, adoption, actor, assessor } = v.use;
  const prior = original(v);
  const pending = { certified: false, dutyOpen: true };
  if (!known(v, certificate) || !known(v, fresh) || !proof || !alternative) return pending;
  const a = audit(v);
  const time = certificate.fields.decidedAt;
  a.check(samePin(alternative.policy, policy) && samePin(alternative.criterion, criterion) &&
    samePin(alternative.decision, prior.decision) && samePin(alternative.adoption, adoption) &&
    alternative.route === prior.alternative && current(alternative, prior.terms.effectiveFrom) &&
    issuedForBilling(v, prior) && current(alternative, time) && current(prior.grant, time) && !samePin(assessor, actor));
  contract(v, a, proof, finding, fresh, time);
  assessment(v, a, fresh, assessor, finding.record, [proof.record], placement.coverage.recordedAt, time);
  decision(v, a, certificate, actor, [finding.record, billingDuty.record], fresh.record, fresh.recordedAt);
  if (a.result() !== 'satisfied') return pending;
  if (!known(v, discharge) || !known(v, disposition)) return { certified: true, dutyOpen: true };
  // The disposition relies on the same specialist finding again. An
  // intervening lapse leaves the earlier certificate intact.
  for (const close of [disposition.fields.decidedAt, discharge.fields.effectiveFrom]) {
    a.check(current(fresh.grant, close) && current(alternative, close) && current(prior.grant, close) &&
      Date.parse(close) < Date.parse(proof.until));
  }
  decision(v, a, disposition, actor, [billingDuty.record, certificate.record], fresh.record, certificate.recordedAt);
  effect(v, a, billing(v), discharge, billingDuty.record, criterion, [certificate.record],
    disposition.recordedAt, disposition);
  return { certified: true, dutyOpen: a.result() !== 'satisfied' };
}

function corrected(v) {
  if (!v.correction?.approval) return false;
  const { procedure, approval: next } = v.correction;
  const prior = original(v);
  const app = one(next.applications);
  if (!app || !before(app.terms.effectiveFrom, v.cutoff) || next.coverage !== 'complete') return false;
  const { formation, target, basis, determination, reviewer } = next;
  const input = predicate => one(formation.links.filter(l => same(l.predicate, predicate)))?.input;
  const predecessor = ref('AnnotationProperty', 'wasRevisionOf', 'prov', 'owl');
  const source = v.approval.formation.links.find(l => same(l.predicate, lesson('revisionOf')));
  const matches = samePin(input(predecessor), v.use.revision) && samePin(input(lesson('revisionOf')), source.input) &&
    samePin(input(lesson('structuredGuidance')), procedure) &&
    resource(v, procedure.endpoint)?.spec.dcterms?.title === formation.guidance.guidance &&
    basis.length === 2 && basis.some(t => samePin(t, v.challenge.conflict.record)) &&
    basis.some(t => samePin(t, v.use.contract.record)) && before(v.challenge.conflict.recordedAt, formation.completeAt) &&
    same(app.level, ref('Concept', 'mandatory', 'lesson')) && same(app.owner, prior.owner) &&
    same(app.graph, prior.graph) && app.mode === prior.mode && app.audience === prior.audience &&
    app.terms.conditions === prior.terms.conditions && app.terms.purpose === prior.terms.purpose &&
    same(app.grant?.actor, prior.grant.actor) && current(reviewer, determination.assessedAt) &&
    !samePin(app.decision, prior.decision) && !samePin(determination.record, v.approval.determination.record);
  return matches && approval(v, target.endpoint, app.record.endpoint, approvalRequest(v, app.record.endpoint));
}

export function ledgerAt(input, request) {
  const v = snapshot(input, request);
  if (!v) return null;
  const { conflict, rule, suspension, billingDuty, placement, reviewDuty, assignment, stands } = v.challenge;
  const impact = trace(v, conflict.assertion.endpoint);
  if (!impact) return null;
  const finding = one(impact.dependent);
  const pending = one(impact.proposals);
  const independent = one(impact.independent);
  if (!finding || !pending || !independent) return null;
  const { adoption, revision, criterion, contract, assessor } = v.use;
  const a = audit(v);
  coveredDuty(v, a, billingDuty, placement, pending.activity, criterion, pending.record, placement.participant);
  if (a.result() !== 'satisfied') return null;
  const review = [];
  let eligibleRevision = null;
  if (!suspended(v)) {
    const answer = approval(v, revision.endpoint, adoption.endpoint, approvalRequest(v, adoption.endpoint));
    if (answer.permitted && !pendingClearance(v)) eligibleRevision = revision.endpoint.name;
  } else {
    challenge(v, a);
    // An independent original basis does not establish the later disposition.
    if (!known(v, stands)) return null;
    assessment(v, a, stands, assessor, independent.review.decision,
      [independent.review.determination, contract.record], suspension.recordedAt, stands.recordedAt);
    if (known(v, assignment.coverage)) {
      a.check(same(assignment.participant.endpoint, v.formation.custody.successor) &&
        before(suspension.recordedAt, reviewDuty.recordedAt));
      coveredDuty(v, a, reviewDuty, assignment, suspension.record, rule.record,
        finding.review.decision, assignment.participant);
    }
    if (a.result() !== 'satisfied') return null;
    if (!known(v, assignment.coverage) || !reviewed(v, finding)) review.push(finding.record.endpoint.name);
    if (corrected(v)?.permitted) eligibleRevision = v.correction.approval.target.endpoint.name;
  }
  return { review, eligibleRevision, ...certification(v, pending) };
}

// A recipient may read an approved brief while fresh clearance to act is
// pending. No private review results or reason for the hold leave this boundary.
export function deliveryAt(input, request) {
  const view = { ...input, cutoff: request.cutoff };
  const pending = { status: 'pending' };
  const app = original(view);
  if (!same(request.actor, app?.grant?.actor) || request.cutoff !== input.cutoff ||
    view.challenge.coverage !== 'complete') return pending;
  const next = view.correction?.approval;
  if (next && before(next.release.payload.from, view.cutoff)) {
    // A withdrawn correction cannot fall back to the earlier brief.
    if (!suspended(view) || !trace(view, view.challenge.conflict.assertion.endpoint)) return pending;
    const a = audit(view);
    challenge(view, a);
    if (a.result() !== 'satisfied') return pending;
    const answer = corrected(view);
    return answer?.permitted ? { status: 'clear', guidance: publicReply(answer) } : pending;
  }
  const read = approvalRequest(view, app.record.endpoint);
  const answer = approval(view, view.use.revision.endpoint, app.record.endpoint, read);
  if (!answer.permitted) return pending;
  return { status: pendingClearance(view) ? 'pending' : 'clear', guidance: publicReply(answer) };
}
