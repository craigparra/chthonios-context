// Authorised, cumulative Ledger exports. A stage supplies resources separately
// from its custody, coverage and issuer records. No live lookups or writes.
import { readFileSync } from 'node:fs';
import { key, readExample } from './memory-profile.js';
import { evaluate, readProfile } from './graph-profile.js';
import { checkPin } from './revision.js';

const root = new URL('../../', import.meta.url);
const load = (...paths) => readExample(paths.map(p => new URL(p, root)));
const terms = load('context/status.yaml', 'context/revisions.yaml', 'prov/properties.yaml',
  'eai/properties.yaml', 'lesson/properties.yaml', 'lesson/instances.yaml',
  'commitment/properties.yaml', 'commitment/instances.yaml');
const draft = readProfile('lesson-draft');
let membership;
const claimMembership = () => membership ??= readProfile('claim-membership');
const contribution = readProfile('lesson-contribution');
const groups = {
  Statement: 'context', ObjectProperty: 'owl', DatatypeProperty: 'owl', Concept: 'skos', ConceptScheme: 'skos',
  Lesson: 'lesson', LessonRevision: 'lesson', Contribution: 'lesson', Adoption: 'lesson', AccountOfUse: 'lesson',
  Decision: 'commitment', Requirement: 'commitment', Determination: 'commitment', Obligation: 'commitment',
  Effect: 'commitment', Commitment: 'commitment', Coverage: 'commitment', Claim: 'claim',
  IntegrationFlow: 'eai', SchemaComponent: 'eai',
};
export const ref = (kind, name, namespace = 'lesson-demo', group = groups[kind] ?? 'prov') =>
  ({ apiVersion: group + '.chthonios.org/v1', kind, namespace, name });
export const term = (namespace, name) => ref('ObjectProperty', name, namespace);
export const reference = ({ apiVersion, kind, metadata: { namespace, name } }) =>
  ({ apiVersion, kind, namespace, name });
export const same = (a, b) => a?.apiVersion === b?.apiVersion && a?.kind === b?.kind &&
  a?.namespace === b?.namespace && typeof a?.name === 'string' && a.name.toLowerCase() === b?.name?.toLowerCase();
export const resource = (view, target) => view.docs.find(d => same(reference(d), target));
export const search = (graph, subject, predicate) =>
  JSON.stringify([key(graph), key(subject), predicate === '*' ? '*' : key(predicate)]);
const statement = d => d.apiVersion === 'context.chthonios.org/v1' && d.kind === 'Statement';
export const links = (view, graph, subject, predicate) => view.docs.filter(d => statement(d) &&
  same(d.spec.context, graph) && same(d.spec.subject, subject) && same(d.spec.predicate, predicate));

const stages = ['formation', 'approval', 'use', 'challenge', 'correction'];
const files = new Map();
function stageFiles(stage) {
  if (!files.has(stage)) {
    const path = 'lesson/examples/' + stage;
    files.set(stage, { docs: load(path + '.yaml'), facts: JSON.parse(readFileSync(new URL(path + '.json', root))) });
  }
  return files.get(stage);
}

// Include searches with no matches only when the export attests completeness.
// Call before removing documents to simulate gaps in an otherwise complete page.
export function coverProfile(view, profile, subject, graph) {
  for (const { predicate } of profile.links) view.coverage.set(search(graph, subject, predicate), 'complete');
  if (profile.closedNamespaces) view.coverage.set(search(graph, subject, '*'), 'complete');
}

export function lessonView(stage = 'formation', variant = 'ordinary') {
  if (!stages.includes(stage)) throw new Error('Unknown Ledger stage ' + stage);
  const view = { docs: [], terms, bindings: [], owners: new Map(), coverage: new Map() };
  if (variant === 'claim') view.terms = terms.concat(load('claim/properties.yaml'));
  for (const t of view.terms) view.coverage.set(key(reference(t)), 'complete');
  for (const name of stages.slice(0, stages.indexOf(stage) + 1)) {
    const { docs, facts } = stageFiles(name);
    view[name] = facts;
    view.cutoff = facts.cutoff;
    for (const { graph, owner } of facts.owners) view.owners.set(key(graph), owner);
    const excluded = new Set();
    for (const doc of docs) {
      const label = doc.metadata.labels?.variant;
      const id = key(reference(doc));
      if (label && label !== variant) { excluded.add(id); continue; }
      view.docs.push(doc);
      if (facts.coverage !== 'complete') continue;
      view.coverage.set(id, 'complete');
      if (statement(doc)) {
        const { context, subject, predicate } = doc.spec;
        view.coverage.set(search(context, subject, predicate), 'complete');
      }
    }
    view.bindings.push(...facts.bindings.filter(b => !excluded.has(key(b.link))));
  }
  const f = view.formation;
  if (f.coverage === 'complete') {
    coverProfile(view, draft, f.revision, f.knowledge.graph);
    if (variant === 'claim') {
      view.owners.set(key(f.claim.graph), f.claim.owner);
      coverProfile(view, claimMembership(), f.claim.record, f.claim.graph);
    }
    for (const { record } of f.submissions) coverProfile(view, contribution, record, f.orders.graph);
  }
  const copy = structuredClone(view);
  if (variant === 'replay') copy.formation.submissions.push(structuredClone(copy.formation.submissions[0]));
  if (variant === 'retired') copy.cutoff = '2026-12-02T12:00:00Z';
  if (variant === 'reversed') {
    copy.docs.reverse();
    copy.bindings.reverse();
    copy.formation.submissions.reverse();
  }
  if (typeof variant === 'function') variant(copy);
  return copy;
}

// Combine graph checks and independent records. An established conflict
// outranks a coverage gap. Never count origins from a failed inspection.
export function audit(view) {
  const results = new Set();
  const include = result => results.add(result);
  const check = ok => { if (!ok) include('violated'); };
  const result = () => results.has('violated') ? 'violated' : results.has('indeterminate') ? 'indeterminate' : 'satisfied';
  function covered(lookup) {
    if (view.coverage.get(lookup) === 'complete') return true;
    include('indeterminate');
    return false;
  }
  const docs = new Map();
  for (const doc of [...view.docs, ...view.terms]) {
    const id = key(reference(doc));
    check(!docs.has(id));
    docs.set(id, doc);
  }
  function resolve(target) {
    const doc = docs.get(key(target));
    if (covered(key(target))) check(doc);
    return doc;
  }
  function pin(link, side = 'object') {
    include(checkPin(view, link, side));
    return view.bindings.find(b => same(b.link, reference(link)) && side === b.side &&
      Date.parse(b.recordedAt) <= Date.parse(view.cutoff));
  }
  function exact(graph, subject, predicate, targets, pinned = false) {
    const found = links(view, graph, subject, predicate);
    const remaining = [...targets];
    resolve(predicate);
    for (const d of found) {
      const parent = d.metadata.annotations?.['iac.chthonios.org/parent-resource'];
      check(parent?.replace(/[^/]+$/, s => s.toLowerCase()) === key(graph));
      const index = remaining.findIndex(t => same(t, d.spec.object));
      if (index < 0) check(false);
      else remaining.splice(index, 1);
      if (pinned) pin(d);
    }
    if (covered(search(graph, subject, predicate))) check(remaining.length === 0);
    return found;
  }
  // For decisions needing accepted Statements, require one accepted status
  // in the same graph as each named assertion. Exclude metadata recursion.
  function asserted(graph, subject, predicate, targets, pinned = false) {
    const expected = [targets].flat().filter(Boolean);
    const found = exact(graph, subject, predicate, expected, pinned);
    for (const target of expected) resolve(target);
    for (const d of found) exact(graph, reference(d), term('context', 'status'), [ref('Concept', 'accepted', 'context')]);
    return found;
  }
  return { check, include, covered, result, resolve, pin, exact, asserted };
}

const role = name => term('lesson', name);
const prov = name => term('prov', name);
const sameSource = (source, other) => same(source.endpoint, other.endpoint) &&
  source.issuer === other.issuer && source.identity === other.identity && source.revision === other.revision;

function checkSource(a, graph, subject, source) {
  for (const link of a.asserted(graph, subject, subject.kind === 'Activity' ? prov('used') : role('source'), source.endpoint)) {
    const binding = a.pin(link);
    if (binding) a.check(sameSource(source, binding));
  }
}

function verifySubmission(view, a, s) {
  const { orders, observations } = view.formation;
  const { graph } = orders;
  const { record, author, contributor, occurrence, source, observation, capture, plan, submittedAt, submissionMode } = s;
  a.include(evaluate(contribution, record, { ...view, owning: orders }).result);
  const doc = a.resolve(record);
  if (doc) {
    const fields = doc.spec.lesson;
    a.check(fields?.circumstances && fields.outcome && fields.submittedAt === submittedAt &&
      fields.submissionMode === submissionMode && doc.spec.prov?.generatedAtTime === submittedAt &&
      Date.parse(submittedAt) <= Date.parse(view.cutoff));
  }
  for (const [predicate, target] of [
    [role('inGraph'), graph], [role('contributor'), contributor], [prov('wasAttributedTo'), author],
    [role('sourceOccurrence'), occurrence], [role('evidence'), s.evidence], [role('observation'), observation],
    [role('authorityBasis'), s.authority], [role('originatingClassRevision'), s.class], [role('personaRevision'), s.persona],
    [prov('wasDerivedFrom'), s.derived], [role('policy'), plan], [prov('wasGeneratedBy'), capture],
  ]) a.asserted(graph, record, predicate, target);
  checkSource(a, graph, record, source);
  if (submissionMode === 'policy') {
    a.check(capture && plan && contributor.kind === 'SoftwareAgent');
    if (capture && plan) {
      a.asserted(graph, capture, prov('wasAssociatedWith'), contributor);
      a.asserted(graph, capture, prov('used'), plan, true);
    }
  } else a.check(submissionMode === 'deliberate' && !capture && !plan);
  if (!observation) return;
  const fact = observations.find(o => same(o.statement, observation));
  if (!fact) return a.include('indeterminate');
  a.check(same(occurrence, fact.occurrence) && sameSource(source, fact.source) && same(author, fact.author));
  const assertion = a.resolve(observation);
  if (assertion) {
    const found = a.asserted(graph, fact.subject, fact.predicate, fact.object);
    a.check(found.includes(assertion));
    a.resolve(fact.subject);
  }
  a.asserted(graph, observation, prov('wasAttributedTo'), author);
  a.asserted(graph, observation, prov('wasGeneratedBy'), occurrence, true);
  checkSource(a, graph, occurrence, fact.source);
}

function verifyCustody(view, a) {
  const { graph, owner, custodian, successor, effective, retirements, privateNote } = view.formation.custody;
  const retired = (person, at) => retirements.some(r => same(r.person, person) && Date.parse(r.at) <= Date.parse(at));
  const current = Date.parse(view.cutoff) >= Date.parse(effective) ? successor : custodian;
  a.resolve(graph);
  a.resolve(owner);
  if (a.covered(key(graph))) a.check(same(view.owners.get(key(graph)), owner));
  a.resolve(current);
  a.check(!retired(current, view.cutoff));
  const { noteGrant } = view.formation;
  a.check(noteGrant && !same(noteGrant, successor) &&
    privateNote.readers.length === 1 && same(privateNote.readers[0], noteGrant));
  for (const s of view.formation.submissions) {
    a.check(!retired(s.contributor, s.submittedAt));
    if (s.submissionMode === 'policy') a.check(retired(s.author, s.submittedAt));
  }
}

// Correlate the independent assessment with the source occurrence and
// derivation, not the number of documents or acknowledgements received.
function countOrigins(view, a, basis) {
  const { submissions, assessments, curator } = view.formation;
  const origins = new Set();
  const unverified = new Set();
  const received = new Map();
  const byOccurrence = new Map();
  const byOrigin = new Map();
  for (const submission of submissions) {
    const { record, occurrence, submission: id, derived } = submission;
    a.check(id && (!received.has(id) || same(received.get(id), record)));
    verifySubmission(view, a, submission);
    if (received.has(id)) continue;
    received.set(id, record);
    const applicable = assessments.filter(r => same(r.record, record) && Date.parse(r.recordedAt) <= Date.parse(view.cutoff));
    a.check(applicable.length <= 1);
    const assessment = applicable[0];
    if (!assessment || assessment.judgement === 'unverified') {
      unverified.add(record.name);
      continue;
    }
    const { origin, assessor, judgement, recordedAt } = assessment;
    a.check(origin && same(assessor, curator) && same(occurrence, assessment.occurrence) &&
      Date.parse(submission.submittedAt) <= Date.parse(recordedAt) && submission.observation);
    const occurrenceKey = key(occurrence);
    a.check(!byOccurrence.has(occurrenceKey) || byOccurrence.get(occurrenceKey) === origin);
    a.check(!byOrigin.has(origin) || byOrigin.get(origin) === occurrenceKey);
    byOrigin.set(origin, occurrenceKey);
    byOccurrence.set(occurrenceKey, origin);
    if (derived) {
      const original = submissions.find(s => same(s.record, derived));
      a.check(judgement === 'derivative' && original && !original.derived &&
        same(original.occurrence, occurrence) && same(original.observation, submission.observation));
    } else a.check(judgement === 'independent');
    if (basis.some(target => same(target, record))) origins.add(origin);
  }
  return { result: a.result(), origins: a.result() === 'satisfied' ? [...origins].sort() : [],
    unverified: [...unverified].sort() };
}

// Each explicit relationship stays at its stated level. No inference from
// a relationship between Lessons to their revisions (or the converse).
function verifyRelations(view, a, graph, subject) {
  const predicates = ['refines', 'generalises', 'complements', 'contradicts', 'supersedes'].map(role);
  for (const predicate of [...predicates, prov('wasDerivedFrom')]) {
    const related = links(view, graph, subject, predicate);
    if (!related.length) continue;
    const targets = related.map(l => l.spec.object);
    a.check(targets.every(t => t?.apiVersion === subject.apiVersion && t.kind === subject.kind));
    a.asserted(graph, subject, predicate, targets);
  }
}

// The optional Claim is a formation input. Recover the unqualified
// expression and its exact links as of synthesis, even on later reads.
function verifyClaim(view, input) {
  const { claim, curator, cutoff, interpretation, observations } = view.formation;
  const { graph, owner, record, canonical, source } = claim;
  const history = { ...view, cutoff, owning: claim };
  const a = audit(history);
  a.include(evaluate(claimMembership(), record, history).result);
  a.check(Date.parse(cutoff) <= Date.parse(view.cutoff) && same(record, input.spec.object));
  a.asserted(graph, record, term('claim', 'inGraph'), graph);
  a.asserted(graph, record, term('claim', 'steward'), owner);
  a.asserted(graph, record, prov('wasAttributedTo'), curator);
  a.asserted(graph, record, term('claim', 'qualification'), []);
  const used = a.pin(input);
  for (const [role, member] of [['canonicalStatement', canonical], ['sourceAssertion', source]]) {
    const found = a.asserted(graph, record, term('claim', role), member.endpoint);
    for (const link of found) {
      a.covered(key(reference(link)));
      a.check(same(reference(link), member.link));
      const object = a.pin(link);
      if (object) a.check(sameSource(object, member));
      const subject = a.pin(link, 'subject');
      if (subject && used) a.check(sameSource(subject, used));
    }
  }
  a.check(same(source.endpoint, interpretation) && !same(canonical.endpoint, interpretation));
  const fact = observations.find(o => same(o.statement, interpretation));
  if (!fact) a.include('indeterminate');
  else {
    const assertions = a.asserted(graph, fact.subject, fact.predicate, fact.object);
    const expression = a.resolve(canonical.endpoint);
    if (expression) a.check(assertions.includes(expression));
  }
  a.asserted(graph, canonical.endpoint, prov('wasAttributedTo'), curator);
  return a.result();
}

export function formation(view, revision) {
  const { knowledge, lesson, curator, synthesis } = view.formation;
  const a = audit(view);
  const { include, asserted } = a;
  include(evaluate(draft, revision, { ...view, owning: knowledge }).result);
  const graph = knowledge.graph;
  const doc = a.resolve(revision);
  if (doc) {
    const required = ['revision', 'guidance', 'rationale', 'purpose', 'applicability', 'limitations'];
    a.check(required.every(field => doc.spec.lesson?.[field]?.trim()));
    a.check(Date.parse(doc.spec.prov?.generatedAtTime) <= Date.parse(view.cutoff));
  }
  const stable = a.resolve(lesson);
  if (stable) a.check(stable.spec.dcterms?.title && Date.parse(stable.spec.prov?.generatedAtTime) <= Date.parse(view.cutoff));
  for (const subject of [lesson, revision]) {
    verifyRelations(view, a, graph, subject);
    asserted(graph, subject, role('inGraph'), graph);
    asserted(graph, subject, prov('wasAttributedTo'), curator);
    asserted(graph, subject, prov('wasGeneratedBy'), synthesis);
  }
  asserted(graph, lesson, role('steward'), knowledge.owner);
  asserted(graph, revision, role('revisionOf'), lesson);
  asserted(graph, synthesis, prov('wasAssociatedWith'), curator);
  const predicate = role('synthesisedFrom');
  const inputs = links(view, graph, revision, predicate);
  // Later endorsement compares the whole outgoing set. At formation, keep
  // the named original inputs even in examples with additional sources.
  if (same(revision, view.formation.revision)) {
    for (const { link, input } of view.formation.basis) {
      if (input.apiVersion === 'lesson.chthonios.org/v1' && input.kind === 'Contribution' && a.covered(key(input))) {
        a.check(view.formation.submissions.some(s => same(s.record, input)));
      }
      const found = inputs.find(d => same(reference(d), link));
      if (found) a.check(same(found.spec.object, input));
      else if (a.covered(search(graph, revision, predicate))) a.check(false);
    }
  }
  const basis = inputs.map(l => l.spec.object);
  for (const input of inputs) {
    const target = input.spec.object;
    if (target?.apiVersion === 'claim.chthonios.org/v1' && target.kind === 'Claim') include(verifyClaim(view, input));
  }
  verifyCustody(view, a);
  return countOrigins(view, a, basis);
}
