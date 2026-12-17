// Private, offline check. Even when a recipient needs a release, the service
// must have a complete protected snapshot of the admission and destination.
import { readFileSync } from 'node:fs';
import { key, readExample } from './memory-profile.js';
import { evaluate, readProfile } from './graph-profile.js';
import { assessReliance } from './assurance.js';
import { checkPin } from './revision.js';
import { claimView, extendView, inspection, membership, ref, reference, search, term } from './claim-membership.js';

const profiles = new Map(['referential', 'materialised'].map(mode =>
  [key(ref('Concept', mode, 'claim')), readProfile('claim-' + mode)]));
const source = ext => new URL('../../claim/examples/promotions.' + ext, import.meta.url);
const docs = readExample([source('yaml')]);
const facts = JSON.parse(readFileSync(source('json')));
const role = name => term('claim', name);
const commitment = name => term('commitment', name);
const accepted = ref('Concept', 'accepted', 'context');
const same = (a, b) => {
  try { return key(a) === key(b); }
  catch (error) {
    if (error.code !== 'ERR_ASSERTION') throw error;
    return false;
  }
};

export function promotionView() {
  const { cutoff, actions, requests, release } = facts;
  const view = { ...claimView(), cutoff, actions, requests, release };
  const searches = actions.flatMap(({ graph, promotion, mode }) =>
    profiles.get(key(mode)).links.map(({ predicate }) => search(graph, promotion, predicate)));
  return structuredClone(extendView(view, docs, { ...facts, searches }));
}

// Restrict comparisons to this approval. Another use of an address could
// legitimately be at a different revision. Compare with the membership
// ruling as well as checking each individual pin against its own history.
function authorisedLinks(view, audit, graph) {
  const versions = new Map();
  function remember(link, side, at) {
    for (const b of view.bindings) {
      if (b.side !== side || !same(b.link, link) || Date.parse(b.recordedAt) > Date.parse(at)) continue;
      const { endpoint, issuer, identity, revision } = b;
      const old = versions.get(key(endpoint));
      if (old) audit.check(issuer === old.issuer && identity === old.identity && revision === old.revision);
      versions.set(key(endpoint), { endpoint, issuer, identity, revision });
    }
  }
  function pinned(link, side, at) {
    audit.include(checkPin({ ...view, cutoff: at }, link, side));
    remember(reference(link), side, at);
  }
  function status(subject) {
    audit.exact(graph, subject, term('context', 'status'), [accepted]);
  }
  function verify(subject, predicate, targets, at, sides = ['object']) {
    for (const link of audit.exact(graph, subject, predicate, targets)) {
      status(reference(link));
      for (const side of sides) pinned(link, side, at);
    }
  }
  return { remember, pinned, verify, status, version: target => versions.get(key(target)) };
}

function decisionBasis(audit, links, action, expression, admission) {
  const { decision, review, claim, promotion, authority, assessor, criterion, mandate, examined, decidedAt } = action;
  const ruling = audit.resolve(decision);
  const assessment = audit.resolve(review);
  const act = ruling?.spec.commitment;
  const finding = assessment?.spec.commitment;
  if (ruling) audit.check(act?.decidedAt === decidedAt && act.authorisedScope === action.scope &&
    same(act.decisionType, ref('Concept', 'acceptance', 'commitment')));
  if (assessment) audit.check(Date.parse(admission.cutoff) <= Date.parse(finding?.assessedAt) &&
    Date.parse(finding.assessedAt) <= Date.parse(decidedAt) && finding.reasoning?.trim() &&
    same(finding.outcome, ref('Concept', 'satisfied', 'commitment')));
  for (const [predicate, targets] of [
    ['actor', [authority]], ['authorityBasis', [mandate]], ['reliesOn', [review]],
    ['addresses', [promotion, claim, action.membership, ...expression]],
  ]) links.verify(decision, commitment(predicate), targets, decidedAt);
  for (const [predicate, targets] of [
    ['assessor', [assessor]], ['criterion', [criterion]], ['assesses', [claim]], ['examined', examined],
  ]) links.verify(review, commitment(predicate), targets, finding?.assessedAt ?? decidedAt);
}

function destination(audit, links, action, canonical, qualifications) {
  const { graph, authority, claim, mode, promotion, decision, acceptance, copies, effectiveFrom } = action;
  const materialised = same(mode, ref('Concept', 'materialised', 'claim'));
  const local = new Map(copies.map(c => [key(c.original), c.local]));
  const originals = materialised ? [canonical, ...qualifications] : [];
  audit.check(copies.length === originals.length && new Set(copies.map(c => key(c.local))).size === copies.length &&
    originals.every(r => local.has(key(r))));
  for (const [predicate, targets] of [
    ['promotes', [claim]], ['destinationGraph', [graph]], ['responsibleAuthority', [authority]],
    ['incorporates', [acceptance]], ['authorisedBy', [decision]],
    ['localCanonical', copies.filter(c => same(c.original, canonical)).map(c => c.local)],
    ['localQualification', copies.filter(c => !same(c.original, canonical)).map(c => c.local)],
  ]) links.verify(promotion, role(predicate), targets, effectiveFrom);
  links.verify(promotion, role('promotionMode'), [mode], effectiveFrom, []);

  const assertion = audit.resolve(acceptance);
  if (assertion) {
    audit.parent(assertion, graph);
    audit.check(same(assertion.spec.subject, authority) && same(assertion.spec.object, claim) &&
      same(assertion.spec.predicate, role('acceptsProposition')));
    audit.resolve(role('acceptsProposition'));
    links.status(acceptance);
    for (const side of ['subject', 'object']) links.pinned(assertion, side, effectiveFrom);
  }

  for (const { local: copy, original } of copies) {
    const from = audit.resolve(original);
    const to = audit.resolve(copy);
    links.verify(copy, role('materialises'), [original], effectiveFrom, ['subject', 'object']);
    links.status(copy);
    if (!from || !to) continue;
    audit.parent(to, graph);
    const rebound = copies.find(c => same(c.original, from.spec.subject))?.local;
    if (rebound) links.pinned(to, 'subject', effectiveFrom);
    audit.check(same(to.spec.subject, rebound ?? from.spec.subject) &&
      same(to.spec.predicate, from.spec.predicate) && same(to.spec.object, from.spec.object));
  }
}

function disclosure(view, audit, links, action, request, expression) {
  const d = view.release;
  if (!d || !same(request.disclosure, d.decision)) return false;
  const { decision, representation, issuer, policy, from, until, audience } = d;
  const ruling = audit.resolve(decision);
  const wording = audit.resolve(representation);
  const act = ruling?.spec.commitment;
  if (ruling) audit.check(act?.authorisedScope === d.authorityScope && act.decidedAt === from &&
    same(act.decisionType, ref('Concept', 'acceptance', 'commitment')));
  if (wording) audit.check(wording.spec.dcterms?.description === d.wording);
  const basis = [action.promotion, action.decision, action.claim, action.membership, ...expression];
  links.verify(decision, commitment('actor'), [issuer], from);
  links.verify(decision, commitment('authorityBasis'), [policy], from);
  links.verify(decision, commitment('addresses'), [representation, ...basis], from);
  if (audit.result() !== 'satisfied' || !same(audience, request.authority) ||
      d.purpose !== request.purpose || d.scope !== request.scope ||
      !(Date.parse(from) <= Date.parse(request.instant) && Date.parse(request.instant) < Date.parse(until))) return false;

  // The authorised projection binds the exact wording to these originals.
  // Delegation can cover recipient access only, never a gap in our own checks.
  const issue = { subject: key(representation), rule: 'inspect-originals',
    evidence: key(action.membership), result: 'indeterminate' };
  audit.include('indeterminate');
  return assessReliance({ result: 'indeterminate', issues: [issue] }, {
    actor: audience, purpose: request.purpose, instant: request.instant, target: links.version(representation),
    criterion: links.version(action.criterion), basis: basis.map(links.version), delegate: true,
    grants: { operation: d.operation, reviewer: d.reviewer },
  }, d.assurances).permitted;
}

export function promotion(view, promotionRef, request) {
  const actions = view.actions.filter(a => same(a.promotion, promotionRef));
  const [action] = actions;
  const admissions = view.admissions.filter(a => same(a.decision, action?.membership));
  const [admission] = admissions;
  if (actions.length > 1 || admissions.length > 1) return { result: 'violated', permitted: false };
  if (!action || !admission) return { result: 'indeterminate', permitted: false };
  const { graph, authority, claim, mode, decision, acceptance, review, effectiveFrom, effectiveUntil } = action;
  const audit = inspection(view);
  const links = authorisedLinks(view, audit, graph);
  const profile = profiles.get(key(mode));
  if (!profile) return { result: 'violated', permitted: false };
  audit.include(evaluate(profile, promotionRef, { ...view, owning: { graph, owner: authority } }).result);
  const record = audit.resolve(promotionRef);
  if (record) audit.check(['scope', 'purpose', 'effectiveFrom', 'effectiveUntil']
    .every(field => record.spec.claim?.[field] === action[field]));
  audit.check(Date.parse(action.decidedAt) <= Date.parse(effectiveFrom) &&
    (!effectiveUntil || Date.parse(effectiveFrom) < Date.parse(effectiveUntil)));
  audit.check(!view.actions.some(a => !same(a.promotion, promotionRef) && same(a.decision, decision)));
  const members = admission.members.filter(m => !same(m.role, role('sourceAssertion')));
  for (const { link } of members) {
    for (const side of ['subject', 'object']) links.remember(link, side, admission.cutoff);
  }
  const meaning = membership(view, claim, action.membership);
  audit.include(meaning.result);
  const expression = members.map(m => m.endpoint);
  decisionBasis(audit, links, action, expression, admission);
  // Even on a partial page a visible local contradiction is decisive. The
  // audit export identifies the expected set, but cannot prove its presence.
  const canonical = meaning.canonical ?? members.find(m => same(m.role, role('canonicalStatement')))?.endpoint;
  const qualifications = meaning.qualifications ??
    members.filter(m => same(m.role, role('qualification'))).map(m => m.endpoint);
  if (canonical) destination(audit, links, action, canonical, qualifications);
  else audit.check(false);

  const now = Date.parse(request.instant);
  const eligible = audit.result() === 'satisfied' && same(request.membership, action.membership) &&
    same(request.authority, authority) && request.scope === action.scope && request.purpose === action.purpose &&
    now <= Date.parse(view.cutoff) && Date.parse(effectiveFrom) <= now && (!effectiveUntil || now < Date.parse(effectiveUntil)) &&
    (!qualifications.length || request.readTogether === true);
  const basis = [decision, acceptance, claim, action.membership, ...expression, review,
    ...action.examined, ...action.copies.map(c => c.local)];
  const authorised = eligible && assessReliance({ result: audit.result(), issues: [] }, {
    actor: request.authority, purpose: request.purpose, instant: request.instant, target: links.version(promotionRef),
    criterion: links.version(action.criterion), basis: basis.map(links.version), grants: { operation: action.operation },
  }, []).permitted;
  const permitted = authorised && (request.disclosure == null ? action.direct === true :
    disclosure(view, audit, links, action, request, expression));
  return { result: audit.result(), permitted };
}
