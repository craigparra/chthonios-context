// The independent export covers a closed set of graphs at one revision per
// address. Reverse coverage includes empty pages in every authorised graph.
import { readFileSync } from 'node:fs';
import { key, readExample } from './memory-profile.js';
import { extendView, inspection, membership, ref, reference, term } from './claim-membership.js';
import { promotion, promotionView } from './claim-promotion.js';
import { checkPin } from './revision.js';

const source = ext => new URL('../../claim/examples/review.' + ext, import.meta.url);
const facts = JSON.parse(readFileSync(source('json')));
const docs = readExample([source('yaml')]);
const statement = name => ref('Statement', name);
const concept = name => ref('Concept', name, 'commitment');
const predicates = [
  ...['examined', 'reliesOn', 'affects'].map(p => term('commitment', p)),
  ...['authorisedBy', 'reliedOnPromotion', 'canonicalStatement', 'qualification',
    'sourceAssertion', 'promotes', 'localCanonical', 'localQualification'].map(p => term('claim', p)),
];
export const reverse = (graph, predicate) => JSON.stringify(['reverse', key(graph), key(predicate)]);
function idOf(value) {
  try { return key(value); }
  catch (error) {
    if (error.code !== 'ERR_ASSERTION') throw error;
  }
}
const same = (a, b) => idOf(a) !== undefined && idOf(a) === idOf(b);

export function reviewView() {
  const view = extendView(promotionView(), structuredClone(docs), structuredClone(facts));
  view.grant = structuredClone(facts.grant);
  view.caller = structuredClone(view.grant.actor);
  for (const graph of view.grant.graphs) {
    for (const predicate of predicates) view.coverage.set(reverse(graph, predicate), facts.coverage);
  }
  return view;
}

function authorised(view) {
  const { grant, caller, cutoff } = view;
  const now = Date.parse(cutoff);
  return grant?.scope === facts.grant.scope && same(caller, grant.actor) && same(caller, facts.grant.actor) &&
    Date.parse(grant.from) <= now && now < Date.parse(grant.until) &&
    facts.grant.graphs.every(g => grant.graphs?.some(r => same(r, g)));
}

// A valid pin in isolation need not denote the same historical endpoint
// used by the challenger, the decision and the downstream finding.
function dependencies(view, audit, effects) {
  const versions = new Map();
  const incoming = new Map();
  function pin(link, at) {
    audit.include(checkPin({ ...view, cutoff: at }, link, 'object'));
    for (const b of view.bindings) {
      if (b.side !== 'object' || !same(b.link, reference(link)) || Date.parse(b.recordedAt) > Date.parse(at)) continue;
      const version = JSON.stringify([b.issuer, b.identity, b.revision]);
      const id = key(b.endpoint);
      if (versions.has(id)) audit.check(versions.get(id) === version);
      versions.set(id, version);
    }
  }
  for (const { graph, subject, predicate, link: address } of facts.dependencies) {
    if (!effects && predicate.namespace === 'commitment') continue;
    const link = audit.resolve(address);
    if (!link) continue;
    const { endpoint, recordedAt } = facts.bindings.find(b => same(b.link, address));
    audit.parent(link, graph);
    audit.resolve(subject);
    audit.check(same(link.spec.subject, subject) && same(link.spec.predicate, predicate) &&
      same(link.spec.object, endpoint));
    audit.exact(graph, subject, predicate, [endpoint]);
    audit.exact(graph, address, term('context', 'status'), [ref('Concept', 'accepted', 'context')]);
    pin(link, recordedAt);
  }
  const expected = new Set(facts.links.filter(r => effects || !same(r, statement('pause-target'))).map(key));
  for (const graph of facts.grant.graphs) {
    for (const p of predicates) {
      if (effects || p.name !== 'affects') audit.covered(reverse(graph, p));
    }
  }
  for (const link of view.docs) {
    if (link.kind !== 'Statement' || link.apiVersion !== 'context.chthonios.org/v1') continue;
    const { subject, predicate, object, context } = link.spec;
    // authorisedBy pins the Decision. Its addresses link pins the
    // Promotion and must agree with every finding's reliedOnPromotion.
    if (same(predicate, term('commitment', 'addresses'))) {
      const action = view.actions.find(a => same(a.graph, context) &&
        same(a.decision, subject) && same(a.promotion, object));
      if (action) pin(link, action.decidedAt);
      continue;
    }
    const p = predicates.find(r => same(r, predicate));
    if (!p || (!effects && p.name === 'affects')) continue;
    audit.check(expected.delete(key(reference(link))));
    audit.check(facts.grant.graphs.some(g => same(g, context)));
    audit.resolve(reference(link));
    pin(link, view.cutoff);
    if (!idOf(subject) || !idOf(object)) {
      audit.check(false);
      continue;
    }
    if (p.name === 'authorisedBy' && !view.actions.some(a => same(a.promotion, subject)))
      audit.include('indeterminate');
    const id = key(object);
    if (!incoming.has(id)) incoming.set(id, []);
    incoming.get(id).push({ subject, role: p.name });
  }
  for (const id of expected) if (audit.covered(id)) audit.check(false);
  return incoming;
}

function requestFor(view, target) {
  const name = Object.keys(view.requests).find(n => same(ref('Promotion', n), target));
  return view.requests[name];
}

function inspect(view, effects) {
  const audit = inspection(view);
  const incoming = dependencies(view, audit, effects);
  const { graph, owner } = facts.owners[0];
  audit.check(same(view.owners.get(key(graph)), owner));
  for (const admission of view.admissions) {
    if (Date.parse(admission.cutoff) <= Date.parse(view.cutoff))
      audit.include(membership(view, admission.claim, admission.decision).result);
  }
  for (const a of view.actions) {
    const request = requestFor(view, a.promotion);
    if (!request) {
      audit.include('indeterminate');
      continue;
    }
    const check = promotion(view, a.promotion, request);
    audit.include(check.result);
    if (!check.permitted) audit.include('indeterminate');
  }
  return { audit, incoming };
}

const empty = result => ({ result, promotions: [], findings: [] });
export function impact(view, target) {
  if (!authorised(view)) return empty('indeterminate');
  if (!idOf(target)) return empty('violated');
  const { audit, incoming } = inspect(view, false);
  audit.resolve(target);
  const result = audit.result();
  if (result !== 'satisfied') return empty(result);

  // Only actual dependencies transmit review. A source link identifies
  // the affected Claim but never substitutes for a local examination.
  const promotions = new Map(), findings = new Map();
  const queue = [target], seen = new Set();
  while (queue.length) {
    const current = queue.pop();
    const id = key(current);
    if (seen.has(id)) continue;
    seen.add(id);
    const action = view.actions.find(a => same(a.promotion, current));
    if (action) promotions.set(id, audit.resolve(current).metadata.name);
    for (const { role, subject } of incoming.get(id) ?? []) {
      if (role === 'reliedOnPromotion') findings.set(key(subject), audit.resolve(subject).metadata.name);
      else if (role !== 'sourceAssertion') queue.push(subject);
    }
    for (const a of view.actions) {
      if (same(a.membership, current) || same(a.acceptance, current)) queue.push(a.promotion);
      const admission = view.admissions.find(r => same(r.decision, a.membership));
      if (admission.members.some(m => same(m.link, current))) queue.push(a.promotion);
    }
  }
  return { result, promotions: [...promotions.values()].sort(), findings: [...findings.values()].sort() };
}

// A local amendment temporarily suspends reliance. Invalid or incomplete
// evidence cannot establish an active set.
export function active(view, instant) {
  const now = Date.parse(instant);
  if (!authorised(view) || !(now <= Date.parse(view.cutoff))) return [];
  const { audit } = inspect(view, true);
  const s = facts.suspension;
  const action = view.actions.find(a => same(a.promotion, s.promotion));
  const decision = audit.resolve(s.decision)?.spec.commitment;
  const effect = audit.resolve(s.effect)?.spec.commitment;
  if (!action || audit.result() !== 'satisfied' || !same(action.authority, s.authority) ||
      !same(action.mandate, s.mandate) || action.scope !== s.scope ||
      decision?.authorisedScope !== s.scope || decision.decidedAt !== s.decidedAt ||
      !same(decision.decisionType, concept('amendment')) || !same(effect?.effectType, concept('amend')) ||
      effect.effectiveFrom !== s.effectiveFrom || effect.effectiveUntil !== s.effectiveUntil) return [];
  const paused = Date.parse(effect.effectiveFrom) <= now && now < Date.parse(effect.effectiveUntil);
  return view.actions.filter(a => !(paused && same(a.promotion, s.promotion)) &&
    promotion(view, a.promotion, { ...requestFor(view, a.promotion), instant }).permitted)
    .map(a => a.promotion.name).sort();
}
