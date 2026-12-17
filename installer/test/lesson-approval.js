// Private Ledger review. Only publicReply may cross the disclosure boundary.
// The snapshot supplies authenticated history, mandates and current grants
// separately from both the graph and the requested operation.
import { isDeepStrictEqual } from 'node:util';
import { assessReliance } from './assurance.js';
import { evaluate, readProfile } from './graph-profile.js';
import { key } from './memory-profile.js';
import { audit, formation, ref, reference, same, search, term } from './lesson-formation.js';

const endorse = readProfile('lesson-endorse');
const release = readProfile('lesson-release');
const adopt = readProfile('lesson-adopt');
const role = name => term('lesson', name);
const prov = name => term('prov', name);
const commitment = name => term('commitment', name);
const classification = name => ref('Concept', name, 'commitment');
const at = Date.parse;
const current = (time, from, until) => at(from) <= at(time) && at(time) < at(until);
export const samePin = (a, b) => same(a?.endpoint, b?.endpoint) &&
  a.issuer === b.issuer && a.identity === b.identity && a.revision === b.revision;

function application(view, adoption) {
  const found = [];
  for (const facts of [view.approval, view.correction?.approval]) {
    for (const app of facts?.applications ?? []) {
      if (same(app.record.endpoint, adoption)) found.push({ facts, app });
    }
  }
  return found.length === 1 ? found[0] : {};
}

export function approvalRequest(view, adoption) {
  const { facts, app } = application(view, adoption);
  if (!app?.grant) return null;
  const { grant, audience, terms } = app;
  const { actor, purpose, criterion, target, basis } = grant;
  return structuredClone({ actor, purpose, criterion, target, basis, delegate: facts.delegate,
    grants: { operation: grant, reviewer: facts.reviewer }, instant: view.cutoff, cutoff: view.cutoff,
    audience, use: terms.purpose });
}

const levels = new Map([
  ['mandatory', 'proof'], ['required-consideration', 'disposition'],
  ['presumptive', 'justify departure'], ['recommended', 'prefer'], ['informative', 'consult'],
]);
const scheme = adopt.links.find(l => l.scheme);
function levelOf(view, target) {
  const resolveTerm = value => {
    const found = view.terms.filter(t => same(reference(t), value));
    if (found.length === 1 && view.coverage.get(key(value)) === 'complete') return found[0];
  };
  const concept = value => {
    if (value?.apiVersion !== 'skos.chthonios.org/v1' || value.kind !== 'Concept') return;
    return resolveTerm(value)?.spec.skos;
  };
  if (!resolveTerm(scheme.scheme)) return;
  let fields = concept(target);
  const belongs = (fields, scheme) => [fields?.inScheme].flat().some(item => same(item, scheme));
  if (!belongs(fields, scheme.scheme)) {
    if (!scheme.allowedExtensionSchemes.some(s => belongs(fields, s) && resolveTerm(s))) return;
    const broader = [fields.broader].flat();
    if (broader.length !== 1) return undefined;
    target = broader[0];
    fields = concept(target);
  }
  if (!belongs(fields, scheme.scheme)) return undefined;
  return [...levels.keys()].find(name => same(target, ref('Concept', name, 'lesson')));
}

// Resolve all applicable obligations before discretionary preferences.
export function expectations(view, targets) {
  const selected = targets.map(t => levelOf(view, t));
  if (selected.includes(undefined)) return null;
  return [...levels].filter(([name]) => selected.includes(name)).map(([, expectation]) => expectation);
}

// checkPin establishes one citation in isolation. Also compare the historical
// identity across roles and require it to have been known at the relevant act.
function bound(a, link, expected, when, side = 'object') {
  a.covered(key(reference(link)));
  const binding = a.pin(link, side);
  if (binding) a.check(samePin(binding, expected) && at(binding.recordedAt) <= at(when));
}
function pinned(a, graph, subject, predicate, objects, when, subjectPin) {
  const expected = [objects].flat();
  const links = a.asserted(graph, subject, predicate, expected.map(o => o.endpoint));
  for (const link of links) {
    bound(a, link, expected.find(o => same(o.endpoint, link.spec.object)), when);
    if (subjectPin) bound(a, link, subjectPin, when, 'subject');
  }
}

function checkFormation(view, a, facts) {
  const { graph, links, completeAt, guidance } = facts.formation;
  const revision = facts.target.endpoint;
  if (same(revision, view.formation.revision)) {
    const inspection = formation({ ...view, cutoff: completeAt }, revision);
    a.include(inspection.result);
    if (inspection.result === 'satisfied') a.check(inspection.origins.length >= 2);
  }
  const doc = a.resolve(revision);
  if (doc) a.check(isDeepStrictEqual(doc.spec.lesson, guidance) &&
    at(doc.spec.prov?.generatedAtTime) <= at(completeAt));
  a.include(evaluate(endorse, revision, { ...view, owning: facts.formation }).result);
  const formationRules = endorse.links.filter(l => !same(l.predicate, role('endorsedBy')));
  a.check(links.every(item => formationRules.some(l => same(l.predicate, item.predicate))));
  for (const { predicate, pin } of formationRules) {
    const expected = links.filter(l => same(predicate, l.predicate));
    const found = a.asserted(graph, revision, predicate, expected.map(l => l.input.endpoint));
    for (const link of found) {
      const item = expected.find(l => same(l.record.endpoint, reference(link)));
      if (!item) { a.check(false); continue; }
      bound(a, link, item.input, completeAt);
      if (pin === 'both') bound(a, link, facts.target, completeAt, 'subject');
    }
  }
  const inputs = links.filter(l => same(l.predicate, role('synthesisedFrom')));
  a.check(inputs.length === facts.basis.length && inputs.every(l => facts.basis.some(b => samePin(l.input, b))));
}

function checkSchemes(a) {
  for (const [name, scheme] of [['disposition', 'DecisionTypeScheme'], ['satisfied', 'OutcomeScheme'],
    ['independent', 'PerformanceModeScheme']]) {
    const target = ref('ConceptScheme', scheme, 'commitment');
    const concept = a.resolve(classification(name));
    a.resolve(target);
    if (concept) a.check(same(concept.spec.skos?.inScheme, target));
  }
}

function assessment(view, a, facts) {
  const { determination: d, formation: { graph, completeAt }, target, criterion, basis, requirement } = facts;
  const record = d.record.endpoint;
  const rule = a.resolve(criterion.endpoint);
  if (rule) {
    const { performanceMode, ...fields } = rule.spec.commitment ?? {};
    a.check(same(performanceMode, classification('independent')) &&
      Object.keys(fields).length === Object.keys(requirement).length - 1 &&
      Object.entries(fields).every(([k, value]) => value === requirement[k]));
  }
  pinned(a, graph, criterion.endpoint, commitment('governedBy'), facts.policy, d.assessedAt);
  const determination = a.resolve(record);
  const fields = determination?.spec.commitment;
  if (determination) a.check(fields?.question === d.question && fields?.reasoning === d.reasoning &&
    fields?.assessedAt === d.assessedAt && same(fields?.outcome, classification('satisfied')) &&
    determination.spec.prov?.generatedAtTime === d.assessedAt);
  a.check(at(completeAt) === at(d.at) && at(d.at) <= at(d.assessedAt) &&
    at(d.assessedAt) <= at(d.recordedAt) && at(d.recordedAt) <= at(view.cutoff));
  for (const [predicate, targets] of [['assessor', d.assessor], ['assesses', target],
    ['criterion', criterion], ['examined', basis]]) {
    pinned(a, graph, record, commitment(predicate), targets, d.assessedAt);
  }
  return { determination: record, assessor: d.assessor.endpoint, assessedAt: d.assessedAt,
    assesses: target, examined: basis, criterion, outcome: fields?.outcome, until: d.until,
    purpose: facts.purpose, issue: { subject: key(target.endpoint), rule: key(criterion.endpoint),
      evidence: key(record), result: 'indeterminate' } };
}

// The addressed set comes from the independent act, never a fresh listing.
// Matching the disposition type alone does not confer another role's authority.
function decision(view, a, facts, graph, roleName, decisionPin, targets, after) {
  const id = decisionPin.endpoint;
  const grants = facts.mandates.filter(m => samePin(m.record, decisionPin));
  if (grants.length !== 1) { a.check(false); return {}; }
  const mandate = grants[0];
  const { decidedAt, recordedAt, actor, authority, scope, from, until } = mandate;
  a.check(mandate.active === true && mandate.role === roleName && same(mandate.graph, graph) &&
    samePin(authority, facts.policy) && current(decidedAt, from, until) && at(after) <= at(decidedAt) &&
    at(decidedAt) <= at(recordedAt) && at(recordedAt) <= at(view.cutoff));
  const decision = a.resolve(id);
  if (decision) {
    const act = decision.spec.commitment;
    a.check(same(act?.decisionType, classification('disposition')) &&
      act.decidedAt === decidedAt && act.authorisedScope === scope);
  }
  pinned(a, graph, targets[0].endpoint, role(roleName), decisionPin, decidedAt, targets[0]);
  for (const [predicate, expected] of [['actor', actor], ['authorityBasis', authority],
    ['addresses', targets], ['reliesOn', facts.determination.record]]) {
    pinned(a, graph, id, commitment(predicate), expected, decidedAt);
  }
  return mandate;
}

function disclosure(view, a, facts, app, after) {
  const { formation: { graph, guidance }, release: { record, payload, decision: act, adoption } } = facts;
  const { endpoint } = record;
  a.include(evaluate(release, endpoint, { ...view, owning: facts.formation }).result);
  const mandate = decision(view, a, facts, graph, 'releasedBy', act, [record, facts.target, facts.endorsement], after);
  a.asserted(graph, endpoint, role('inGraph'), graph);
  if (mandate.actor) a.asserted(graph, endpoint, prov('wasAttributedTo'), mandate.actor.endpoint);
  pinned(a, graph, endpoint, prov('wasDerivedFrom'), facts.target, mandate.decidedAt, record);
  const doc = a.resolve(endpoint);
  const { delivery, audience, use, technique, conditions, limitations, from, until, alternative } = payload;
  if (doc) {
    const { dcterms: d, lesson, prov } = doc.spec;
    a.check(d?.identifier === delivery && d.description === technique && d.abstract === conditions &&
      d.rights === limitations && d.valid === from + '/' + until && lesson?.purpose === use &&
      at(prov?.generatedAtTime) <= at(mandate.decidedAt));
  }
  a.check(samePin(adoption, app.record) && audience === app.audience && use === app.terms.purpose &&
    technique === guidance.guidance && limitations === guidance.limitations &&
    conditions === guidance.applicability && alternative === app.alternative &&
    at(mandate.decidedAt) <= at(from));
  return { after: mandate.recordedAt, allowed: facts.release.active === true && current(view.cutoff, from, until),
    delivery: { delivery, audience, use, technique, conditions, limitations, from, until, alternative } };
}

function adoptionTerms(view, a, facts, app, after) {
  const { graph, owner, record, terms, policy, mode } = app;
  const id = record.endpoint;
  const profile = evaluate(adopt, id, { ...view, owning: app });
  a.include(profile.result);
  const targets = [record, facts.target, policy, facts.endorsement];
  if (mode === 'release') targets.push(facts.release.decision);
  const mandate = decision(view, a, facts, graph, 'authorisedBy', app.decision, targets, after);
  const document = a.resolve(id);
  if (document) a.check(isDeepStrictEqual(document.spec.lesson, terms) && terms.purpose && terms.conditions &&
    terms.successionTerms && at(document.spec.prov?.generatedAtTime) <= at(mandate.decidedAt) &&
    at(mandate.decidedAt) <= at(terms.effectiveFrom));
  const plan = a.resolve(policy.endpoint);
  if (plan) a.check(plan.spec.dcterms?.title === app.rule && mandate.scope === app.rule);
  for (const [predicate, object] of [[role('inGraph'), graph], [role('adopter'), owner],
    [prov('wasGeneratedBy'), app.activity], [role('adoptionLevel'), app.level]]) {
    a.asserted(graph, id, predicate, object);
  }
  if (mandate.actor) a.asserted(graph, id, prov('wasAttributedTo'), mandate.actor.endpoint);
  pinned(a, graph, id, role('adoptsRevision'), facts.target, mandate.decidedAt, record);
  pinned(a, graph, id, role('policy'), policy, mandate.decidedAt);
  if (profile.result === 'satisfied') a.check(levelOf(view, app.level) === app.expectation);
  return current(view.cutoff, terms.effectiveFrom, terms.effectiveUntil) && facts.current.skill === app.skill;
}

// The complete export also attests empty formation searches. Preserve a
// separately supplied partial page, including a withheld procedure list.
function snapshot(view, facts) {
  const coverage = new Map(view.coverage);
  if (facts.coverage === 'complete') {
    for (const { predicate, minimum } of endorse.links) {
      const lookup = search(facts.formation.graph, facts.target.endpoint, predicate);
      if (minimum === 0 && !coverage.has(lookup)) coverage.set(lookup, 'complete');
    }
  }
  // checkPin rejects conflicting versions. For repeated confirmations of
  // one version use the earliest evidence, independent of page order.
  const bindings = [...view.bindings].sort((a, b) => at(a.recordedAt) - at(b.recordedAt));
  return { ...view, coverage, bindings };
}

const deny = result => ({ result, permitted: false, delivery: null });
export function approval(input, revision, adoption, request) {
  const { facts, app } = application(input, adoption);
  if (!app || !same(facts.target.endpoint, revision) || !['release', 'direct'].includes(app.mode)) {
    return deny('violated');
  }
  const view = snapshot(input, facts);
  const a = audit(view);
  checkFormation(view, a, facts);
  checkSchemes(a);
  if (app.grant?.actor) a.resolve(app.grant.actor);
  const finding = assessment(view, a, facts);
  const { graph, guidance, links } = facts.formation;
  const endorsement = decision(view, a, facts, graph, 'endorsedBy', facts.endorsement,
    [facts.target, ...links.map(l => l.record)], facts.determination.recordedAt);
  const route = app.mode === 'release' ? disclosure(view, a, facts, app, endorsement.recordedAt) : {
    allowed: true, after: endorsement.recordedAt, delivery: { technique: guidance.guidance,
      conditions: guidance.applicability, limitations: guidance.limitations, use: app.terms.purpose },
  };
  const effective = adoptionTerms(view, a, facts, app, route.after);
  if (a.result() !== 'satisfied') return deny(a.result());

  // A delegated judgement can settle the specialist question only. Neither
  // missing graph evidence nor a missing operation grant can be delegated.
  const result = facts.judgement;
  const report = { result, issues: result === 'indeterminate' ? [finding.issue] : [] };
  if (!request || !effective || !route.allowed || facts.clearance !== 'clear' ||
    request.cutoff !== view.cutoff || request.instant !== view.cutoff || request.audience !== app.audience ||
    request.use !== app.terms.purpose || !app.grant || !same(app.grant.actor, request.actor)) return deny(result);
  for (const grant of [app.grant, request.grants?.operation]) {
    if (!grant || !samePin(grant.adoption, app.record) ||
      grant.audience !== request.audience || grant.use !== request.use) return deny(result);
  }
  const trusted = { ...request, delegate: facts.delegate, grants: { operation: app.grant, reviewer: facts.reviewer } };
  const permitted = assessReliance(report, trusted, [finding]).permitted &&
    assessReliance(report, request, [finding]).permitted;
  return { result, permitted, delivery: permitted ? route.delivery : null };
}

export const publicReply = answer => answer.permitted ? answer.delivery : { status: 'pending' };
