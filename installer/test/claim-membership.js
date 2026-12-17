// Offline, authorised snapshots of the Ledger example. The service, not the
// graph under review, supplies the audit records, ownership and coverage.
import { readFileSync } from 'node:fs';
import { key, readExample } from './memory-profile.js';
import { evaluate, readProfile } from './graph-profile.js';
import { checkPin } from './revision.js';

const profile = readProfile('claim-membership');
const root = new URL('../../', import.meta.url);
const load = (...paths) => readExample(paths.map(p => new URL(p, root)));
const facts = JSON.parse(readFileSync(new URL('claim/examples/facts.json', root)));
const sources = load('claim/examples/sources.yaml');
const records = load('claim/examples/membership.yaml');
const terms = load('context/status.yaml', 'context/revisions.yaml', 'prov/properties.yaml',
  'eai/properties.yaml', 'claim/properties.yaml', 'claim/instances.yaml',
  'commitment/properties.yaml', 'commitment/instances.yaml');

const groups = { Statement: 'context', Claim: 'claim', Promotion: 'claim', ObjectProperty: 'owl',
  Decision: 'commitment', Determination: 'commitment', Requirement: 'commitment', Effect: 'commitment',
  Concept: 'skos', ConceptScheme: 'skos', IntegrationFlow: 'eai', SchemaComponent: 'eai',
  ServiceInterface: 'eai', Contract: 'eai' };
export const ref = (kind, name, namespace = 'claim-demo', group = groups[kind] ?? 'prov') =>
  ({ apiVersion: group + '.chthonios.org/v1', kind, namespace, name });
export const term = (namespace, name) => ref('ObjectProperty', name, namespace);
export const reference = ({ apiVersion, kind, metadata: { namespace, name } }) =>
  ({ apiVersion, kind, namespace, name });
export const resource = (view, target) => view.docs.find(d => key(reference(d)) === key(target));
export const search = (graph, subject, predicate) => JSON.stringify([key(graph), key(subject), key(predicate)]);
const isStatement = d => d.kind === 'Statement' && d.apiVersion === 'context.chthonios.org/v1';
function id(value) {
  try {
    return key(value);
  } catch (error) {
    if (error.code !== 'ERR_ASSERTION') throw error;
  }
}
const same = (a, b) => id(a) !== undefined && id(a) === id(b);
const order = (a, b) => key(a).localeCompare(key(b));
const attr = term('prov', 'wasAttributedTo');
const status = term('context', 'status');
const role = name => term('claim', name);
const commitment = name => term('commitment', name);

// Only complete exports warrant recording complete searches. Empty searches
// must be declared too. A test can then remove coverage for a restricted read.
export function extendView(view, docs, evidence) {
  const extraTerms = evidence.terms ?? [];
  view.docs.push(...docs);
  view.terms.push(...extraTerms);
  view.bindings.push(...evidence.bindings);
  for (const { graph, owner } of evidence.owners) view.owners.set(key(graph), owner);
  if (evidence.coverage === 'complete') {
    for (const d of [...docs, ...extraTerms]) {
      view.coverage.set(key(reference(d)), 'complete');
      if (isStatement(d) && id(d.spec.subject) && id(d.spec.context) && id(d.spec.predicate)) {
        const { context, subject, predicate } = d.spec;
        view.coverage.set(search(context, subject, predicate), 'complete');
      }
    }
    for (const lookup of evidence.searches ?? []) view.coverage.set(lookup, 'complete');
  }
  return view;
}

export function claimView(stage = 'original', variant) {
  const { stages, retired, assertions, origins, admissions } = facts;
  const cutoff = stages[stage];
  if (!cutoff) throw new Error('Unknown example stage ' + stage);
  const docs = [...sources, ...(stage === 'sources' ? [] : records)]
    .filter(d => !d.metadata.labels?.stage || stages[d.metadata.labels.stage] <= cutoff);
  const predicates = docs.filter(d => d.kind === 'ObjectProperty');
  const searches = admissions.flatMap(({ graph, claim }) =>
    profile.links.map(({ predicate }) => search(graph, claim, predicate)));
  const view = extendView({ cutoff, stages, assertions, origins, admissions, docs: [], terms: [], bindings: [],
    coverage: new Map(), owners: new Map(), archive: [] }, docs.filter(d => !predicates.includes(d)),
    { ...facts, searches, terms: terms.concat(predicates) });
  for (const { link, at } of retired) {
    if (at > cutoff) continue;
    const doc = resource(view, link);
    view.archive.push({ doc, at });
    view.docs.splice(view.docs.indexOf(doc), 1);
  }
  const snapshot = structuredClone(view);
  variant?.(snapshot);
  return snapshot;
}

export function originCount(view, assertions) {
  const observations = new Set();
  for (const { assertion, derivation, occurrence } of view.origins) {
    if (!assertions.some(r => same(r, assertion))) continue;
    const link = resource(view, derivation);
    if (!link || !same(link.spec.subject, assertion) ||
        !same(link.spec.predicate, term('prov', 'wasDerivedFrom')) ||
        checkPin(view, link, 'object') !== 'satisfied') throw new Error('Unverified observation');
    observations.add(occurrence);
  }
  return observations.size;
}

// Compare an authorised export against the exact objects of each search.
// A visible extra always conflicts. An omission depends on search coverage.
export function inspection(view) {
  const results = new Set();
  const check = valid => { if (!valid) results.add('violated'); };
  function covered(lookup) {
    if (view.coverage.get(lookup) === 'complete') return true;
    results.add('indeterminate');
    return false;
  }
  const resources = new Map([...view.docs, ...view.terms].map(d => [key(reference(d)), d]));
  const outgoing = new Map();
  for (const link of view.docs.filter(isStatement)) {
    const { spec } = link;
    if (!id(spec.subject) || !id(spec.predicate) || !id(spec.context)) continue;
    const lookup = search(spec.context, spec.subject, spec.predicate);
    if (!outgoing.has(lookup)) outgoing.set(lookup, []);
    outgoing.get(lookup).push(link);
  }
  function resolve(target) {
    const doc = resources.get(key(target));
    if (covered(key(target))) check(doc);
    return doc;
  }
  function parent(link, graph) {
    const annotation = link.metadata.annotations?.['iac.chthonios.org/parent-resource'];
    check(same(link.spec.context, graph) &&
      annotation?.replace(/[^/]+$/, name => name.toLowerCase()) === key(graph));
  }
  function exact(graph, subject, predicate, expected, pin = false) {
    resolve(predicate);
    const lookup = search(graph, subject, predicate);
    const links = outgoing.get(lookup) ?? [];
    if (covered(lookup)) check(links.length === expected.length);
    const remaining = expected.map(key);
    for (const link of links) {
      parent(link, graph);
      const i = remaining.indexOf(id(link.spec.object));
      if (i < 0) check(false);
      else remaining.splice(i, 1);
      if (pin) results.add(checkPin(view, link, 'object'));
    }
    return links;
  }
  function result() {
    return results.has('violated') ? 'violated' : results.has('indeterminate') ? 'indeterminate' : 'satisfied';
  }
  return { check, covered, resolve, parent, exact, result, include: value => results.add(value) };
}

function verifyDecision(admission, audit, comparePin) {
  const { graph, decision, claim, steward, mandate, review, author, criterion, examined, members, cutoff } = admission;
  const { check, resolve, exact } = audit;
  const ruling = resolve(decision);
  const assessment = resolve(review);
  const act = ruling?.spec.commitment;
  const finding = assessment?.spec.commitment;
  if (ruling) check(act?.decidedAt === cutoff && act.authorisedScope === admission.scope &&
    same(act.decisionType, ref('Concept', 'acceptance', 'commitment')));
  if (assessment) check(Date.parse(finding?.assessedAt) <= Date.parse(cutoff) && finding.reasoning &&
    same(finding.outcome, ref('Concept', 'satisfied', 'commitment')));
  function verified(subject, predicate, targets, pin = true) {
    for (const link of exact(graph, subject, commitment(predicate), targets, pin)) {
      if (['addresses', 'assesses', 'examined'].includes(predicate)) comparePin(link, 'object');
      exact(graph, reference(link), status, [ref('Concept', 'accepted', 'context')]);
    }
  }
  for (const [predicate, targets] of [
    ['actor', [steward]], ['authorityBasis', [mandate]], ['reliesOn', [review]],
    ['addresses', [claim, ...members.map(m => m.link)]],
  ]) verified(decision, predicate, targets);
  verified(review, 'assessor', [author], false);
  for (const [predicate, targets] of [['criterion', [criterion]], ['assesses', [claim]], ['examined', examined]]) {
    verified(review, predicate, targets);
  }
}

export function membership(view, claim, decision) {
  const admission = view.admissions.find(a => same(a.decision, decision));
  if (!admission) return { result: 'indeterminate' };
  const { cutoff, graph, steward, author, members } = admission;
  if (!same(claim, admission.claim) || Date.parse(cutoff) > Date.parse(view.cutoff)) return { result: 'violated' };

  // A retired link is still resolvable as evidence. Only links active at
  // the decision cutoff participate in the membership search.
  const docs = view.docs.filter(d => !d.metadata.labels?.stage || view.stages[d.metadata.labels.stage] <= cutoff);
  const history = { ...view, cutoff, docs: docs.concat(view.archive.map(a => a.doc)) };
  const snapshot = { ...view, cutoff, owning: { graph, owner: steward },
    docs: docs.concat(view.archive.filter(a => a.at > cutoff).map(a => a.doc)) };
  const audit = inspection(snapshot);
  const { check, resolve, exact } = audit;
  audit.include(evaluate(profile, claim, snapshot).result);
  // checkPin verifies each link independently. A shared address must also
  // identify the same historical resource across all uses in this ruling.
  const versions = new Map();
  function comparePin(link, side) {
    const linkId = key(reference(link));
    for (const binding of history.bindings) {
      if (binding.side !== side || key(binding.link) !== linkId ||
          Date.parse(binding.recordedAt) > Date.parse(cutoff)) continue;
      const endpoint = key(binding.endpoint);
      const version = JSON.stringify([binding.issuer, binding.identity, binding.revision]);
      if (versions.has(endpoint)) check(versions.get(endpoint) === version);
      versions.set(endpoint, version);
    }
  }
  const ruling = inspection(history);
  verifyDecision(admission, ruling, comparePin);
  audit.include(ruling.result());
  exact(graph, claim, role('inGraph'), [graph]);
  exact(graph, claim, role('steward'), [steward]);
  exact(graph, claim, attr, [author]);

  // Inspect a named member even if a malformed subject excluded it from
  // the outgoing search and the caller has only a partial page.
  for (const member of members) {
    const link = resource(snapshot, member.link);
    if (link) check(same(link.spec.subject, claim));
  }
  const expression = {};
  for (const name of ['canonicalStatement', 'qualification', 'sourceAssertion']) {
    const predicate = role(name);
    const expected = members.filter(m => same(m.role, predicate));
    const links = exact(graph, claim, predicate, expected.map(m => m.endpoint));
    expression[name] = links.map(link => link.spec.object);
    for (const link of links) {
      comparePin(link, 'subject');
      comparePin(link, 'object');
      const member = expected.find(m => same(m.link, reference(link)));
      check(member && same(member.endpoint, link.spec.object));
      const fact = view.assertions.find(a => same(a.statement, link.spec.object));
      if (!fact) { audit.include('indeterminate'); continue; }
      const assertion = resolve(fact.statement);
      if (!assertion) continue;
      const scope = fact.graph;
      if (name !== 'sourceAssertion') check(same(scope, graph));
      audit.parent(assertion, scope);
      for (const field of ['subject', 'predicate', 'object']) {
        check(same(assertion.spec[field], fact[field]));
        resolve(fact[field]);
      }
      resolve(scope);
      const owner = view.owners.get(key(scope));
      if (owner) { check(same(owner, fact.owner)); resolve(owner); }
      else if (audit.covered(key(scope))) check(false);
      resolve(fact.author);
      resolve(fact.status);
      exact(scope, fact.statement, attr, [fact.author]);
      exact(scope, fact.statement, status, [fact.status]);
    }
  }
  const result = audit.result();
  if (result !== 'satisfied') return { result };
  return { result, canonical: expression.canonicalStatement[0],
    qualifications: expression.qualification.sort(order), sources: expression.sourceAssertion.sort(order) };
}
