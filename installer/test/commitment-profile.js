// Offline reader for the synthetic profile. The expected references and pins
// are supplied independently of the observed bindings for those addresses.
import assert from 'node:assert/strict';
import { key, readExample } from './memory-profile.js';

const commitment = 'commitment.chthonios.org/v1';
const prov = 'prov.chthonios.org/v1';
const context = 'context.chthonios.org/v1';
const owl = 'owl.chthonios.org/v1';
const skos = 'skos.chthonios.org/v1';
const term = (apiVersion, namespace, kind, name) => ({ apiVersion, namespace, kind, name });
const refOf = ({ apiVersion, kind, metadata: { namespace, name } }) => term(apiVersion, namespace, kind, name);
const terms = index(readExample([
  'commitment/properties.yaml', 'commitment/instances.yaml', 'context/status.yaml',
].map(path => new URL('../../' + path, import.meta.url))));
const statusPredicate = key(term(owl, 'context', 'ObjectProperty', 'status'));
const text = value => typeof value === 'string' && value.trim().length > 0;
const values = value => value === undefined ? [] : [value].flat();

const linksByKind = {
  Requirement: { governedBy: [1, 'Plan'] },
  Obligation: {
    arisesUnder: [1, 'Requirement'], triggeredBy: [1, 'occurrence'], concerns: ['+', 'record'],
    owedTo: ['*', 'agent'], beneficiary: ['*', 'agent'], governingAuthority: ['?', 'agent'],
    overseer: ['?', 'agent'], relatedDuty: ['*', 'Obligation'],
  },
  Commitment: {
    participant: [1, 'agent'], acceptedByDecision: [1, 'Decision'], underMandate: [1, 'Plan'],
    includesItem: ['*', 'record'],
  },
  Coverage: {
    undertaking: [1, 'Commitment'], covers: [1, 'Obligation'], attachmentBasis: [1, 'record'],
    previousCoverage: ['?', 'Coverage'],
  },
  Determination: {
    assessor: [1, 'agent'], assesses: [1, 'record'], criterion: [1, 'Requirement'],
    examined: ['+', 'record'], challenges: ['*', 'Determination'],
  },
  Decision: {
    actor: [1, 'agent'], authorityBasis: [1, 'Plan'], addresses: ['+', 'record'],
    reliesOn: ['*', 'Determination'],
  },
  Effect: {
    affects: ['?', 'record'], followsDecision: ['?', 'Decision'], appliesRule: [1, 'Requirement'],
    supportedBy: ['+', 'record'], revisesEffect: ['?', 'Effect'],
  },
};

function stableIdentity(identity, label) {
  assert(Array.isArray(identity) && identity.length === 2 && identity.every(text),
    `invalid ${label} identity`);
}

export function obligationKey(trigger, requirement, units) {
  stableIdentity(trigger, 'trigger');
  stableIdentity(requirement, 'requirement');
  assert(Array.isArray(units) && units.length, 'expected distinguishing units');
  const roles = new Set();
  for (const unit of units) {
    assert(Array.isArray(unit) && unit.length === 2 && text(unit[0]) && !roles.has(unit[0]),
      'invalid or duplicate unit role');
    stableIdentity(unit[1], 'unit');
    roles.add(unit[0]);
  }
  return JSON.stringify(['obligation', trigger, requirement, units]);
}

function readKey(value, expectedTag) {
  let parts;
  try {
    parts = JSON.parse(value);
  } catch {
    assert.fail('expected an encoded logical key');
  }
  assert(Array.isArray(parts) && (!expectedTag || parts[0] === expectedTag),
    `expected an encoded ${expectedTag ?? 'logical'} key`);
  const [tag, ...components] = parts;
  assert((tag === 'obligation' && components.length === 3) ||
    (tag === 'coverage' && components.length === 4), 'invalid logical key components');
  const encode = tag === 'obligation' ? obligationKey : coverageKey;
  assert.equal(encode(...components), value, `noncanonical ${tag} key`);
  return parts;
}

export function coverageKey(duty, undertaking, capacity, attachment) {
  readKey(duty, 'obligation');
  stableIdentity(undertaking, 'undertaking');
  stableIdentity(attachment, 'attachment');
  assert(text(capacity), 'invalid responsibility capacity');
  return JSON.stringify(['coverage', duty, undertaking, capacity, attachment]);
}

function index(docs) {
  const result = new Map();
  for (const doc of docs) {
    const id = key(refOf(doc));
    assert(!result.has(id), `duplicate resource ${id}`);
    result.set(id, doc);
  }
  return result;
}

function resolve(records, ref, type = 'record') {
  const id = key(ref);
  const doc = records.get(id);
  assert(doc, `unresolved ${type} ${id}`);
  let valid;
  switch (type) {
    case 'record': return doc;
    case 'agent':
      valid = doc.apiVersion === prov && ['Agent', 'Person', 'SoftwareAgent', 'Organization'].includes(doc.kind);
      break;
    case 'occurrence':
      valid = (doc.apiVersion === prov && doc.kind === 'Activity') ||
        (doc.apiVersion === commitment && doc.kind === 'Decision');
      break;
    default:
      valid = doc.apiVersion === (Object.hasOwn(linksByKind, type) ? commitment : prov) && doc.kind === type;
  }
  assert(valid, `expected ${type} at ${id}`);
  return doc;
}

function concept(ref, namespace, scheme, label) {
  const value = resolve(terms, ref);
  assert(ref.apiVersion === skos && ref.namespace === namespace && ref.kind === 'Concept' &&
    value.spec.skos?.inScheme &&
    key(value.spec.skos.inScheme) === key(term(skos, namespace, 'ConceptScheme', scheme)),
  `${label} outside ${scheme} scheme`);
  return value.metadata.name.toLowerCase();
}

export function instant(value, label) {
  const match = typeof value === 'string' && value.match(
    /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,3}))?(Z|[+-]\d\d:\d\d)$/);
  const time = match ? Date.parse(value) : NaN;
  const wallClock = match && Date.parse(match[1] + 'Z');
  assert(Number.isFinite(time) && Number.isFinite(wallClock) &&
    new Date(wallClock).toISOString().slice(0, 19) === match[1], `invalid ${label}`);
  return time;
}

// Orders supplies some background records without an entry time. A dated
// entry always takes precedence. Ordinary links and statuses accompany their
// parent records, while an inclusion Statement is a separate publication.
export function available(profile, id, cutoff) {
  const doc = profile.records.get(id);
  if (!doc) return false;
  const fact = profile.facts.records[id];
  if (fact) return instant(fact.recordedAt, 'record time') <= cutoff;
  return profile.facts.staticInputs?.[id] === true ||
    (doc.apiVersion === context && doc.kind === 'Statement' &&
      doc.spec.predicate.name.toLowerCase() !== 'includesitem');
}

function comparePin(profile, ref, expected, label) {
  const address = key(ref);
  assert(expected, `missing pin for ${label}`);
  assert.equal(key(expected.ref), address, `wrong pin reference for ${label}`);
  stableIdentity(expected.identity, 'expected');
  const observed = profile.facts.bindings?.[address];
  assert(observed, `missing observed binding for ${address}`);
  assert.equal(key(observed.ref), address, `wrong observed reference for ${label}`);
  stableIdentity(observed.identity, 'observed');
  assert.deepEqual(observed.identity, expected.identity, `wrong identity for ${label}`);
  assert(text(expected.revision) && observed.revision === expected.revision, `wrong revision for ${label}`);
  const doc = resolve(profile.records, ref);
  if (doc.spec.owl?.versionInfo !== undefined) {
    assert.equal(doc.spec.owl.versionInfo, expected.revision, `wrong record revision for ${label}`);
  }
  return expected;
}

function bind(profile, id, ref) {
  const pin = comparePin(profile, ref, profile.facts.pins?.[id], id);
  profile.pins.set(id, pin);
}

function recordFacts(profile, id) {
  const fact = profile.facts.records?.[id];
  assert(fact, `missing recorded facts for ${id}`);
  const graph = resolve(profile.records, fact.graph, 'Entity');
  const owner = profile.facts.owners?.[key(fact.graph)];
  assert(owner, `missing graph owner for ${id}`);
  resolve(profile.records, owner, 'agent');
  assert.equal(key(graph.spec.prov?.wasAttributedTo), key(owner), `wrong graph owner for ${id}`);
  instant(fact.recordedAt, `recordedAt for ${id}`);
  return fact;
}

function checkStatements(profile, statements) {
  const statuses = new Map();
  const relationships = new Map();
  for (const [id, statement] of statements) {
    const { subject, predicate, object, context: graph } = statement.spec;
    const predicateId = key(predicate);
    const isStatus = predicateId === statusPredicate;
    if (isStatus ? statements.get(key(subject))?.spec.predicate.namespace !== 'commitment' :
      predicate.namespace !== 'commitment') continue;
    const parent = statement.metadata.annotations?.['iac.chthonios.org/parent-resource'];
    assert(text(parent) && parent.replace(/[^/]+$/, name => name.toLowerCase()) === key(graph),
      `wrong graph parent on ${id}`);
    if (isStatus) {
      concept(object, 'context', 'StatementStatus', 'curation status');
      assert(!statuses.has(key(subject)), `duplicate status for ${key(subject)}`);
      statuses.set(key(subject), key(graph));
      continue;
    }
    const owner = resolve(profile.records, subject);
    const property = resolve(terms, predicate).metadata.name;
    const multiplicity = linksByKind[owner.kind]?.[property];
    assert(owner.apiVersion === commitment && multiplicity,
      `unexpected relationship ${property} on ${key(subject)}`);
    assert.equal(key(graph), key(recordFacts(profile, key(subject)).graph), `wrong link graph on ${id}`);
    resolve(profile.records, object, multiplicity[1]);
    bind(profile, id, object);
    const byProperty = profile.links.get(key(subject)) ?? new Map();
    profile.links.set(key(subject), byProperty);
    const existing = byProperty.get(property) ?? [];
    assert(!existing.some(link => key(link.spec.object) === key(object)), `duplicate ${property} on ${key(subject)}`);
    byProperty.set(property, [...existing, statement]);
    relationships.set(id, key(graph));
  }
  for (const [id, graph] of relationships) {
    assert.equal(statuses.get(id), graph, `expected one graph-scoped status for ${id}`);
  }
}

function checkActivity(profile, id, doc) {
  const fact = recordFacts(profile, id);
  const activity = doc.spec.prov;
  assert(activity, `missing provenance on ${id}`);
  resolve(profile.records, activity.wasAssociatedWith, 'agent');
  assert.equal(key(activity.wasAssociatedWith), key(fact.actor), `wrong activity actor on ${id}`);
  const occurred = instant(fact.occurredAt, 'occurrence time');
  assert.equal(instant(activity.endedAtTime, 'activity end'), occurred, `wrong occurrence time on ${id}`);
  assert(instant(fact.recordedAt, 'record time') >= occurred, `record time precedes occurrence on ${id}`);
  const actual = values(activity.used).map(key);
  const expected = fact.inputs ?? [];
  assert(Array.isArray(expected), `invalid activity input facts on ${id}`);
  const expectedKeys = expected.map(pin => key(pin.ref));
  assert(new Set(actual).size === actual.length, `duplicate versioned input on ${id}`);
  assert.deepEqual([...actual].sort(), [...expectedKeys].sort(), `wrong versioned inputs on ${id}`);
  for (const input of expected) comparePin(profile, input.ref, input, `activity input on ${id}`);
}

function checkLinks(profile, id, kind, spec) {
  const links = profile.links.get(id) ?? new Map();
  for (const [role, [count]] of Object.entries(linksByKind[kind])) {
    assert(!Object.hasOwn(spec, role), `${role} belongs in a Statement on ${id}`);
    const found = links.get(role)?.length ?? 0;
    assert(count === '*' || (count === '+' && found > 0) || (count === '?' && found <= 1) ||
      (count === 1 && found === 1), `wrong cardinality for ${role} on ${id}`);
  }
  return links;
}

const pinOf = (profile, link) => profile.pins.get(key(refOf(link)));
const objectOf = (links, role) => links.get(role)?.[0]?.spec.object;

function checkDuty(profile, id, doc, fact, links) {
  const requirement = pinOf(profile, links.get('arisesUnder')[0]);
  const trigger = pinOf(profile, links.get('triggeredBy')[0]);
  recordFacts(profile, key(trigger.ref));
  const declared = profile.facts.unitRoles?.[key(requirement.ref)];
  assert(Array.isArray(declared) && Array.isArray(fact.units) &&
    fact.units.length === declared.length, `missing or mismatched duty units on ${id}`);
  const subjects = new Map(links.get('concerns').map(link => [key(refOf(link)), pinOf(profile, link)]));
  const units = fact.units.map(({ role, link }, position) => {
    assert.equal(role, declared[position], `wrong unit role order on ${id}`);
    const subject = subjects.get(key(link));
    assert(subject, `wrong duty subject for ${role} on ${id}`);
    return [role, subject.identity];
  });
  const logicalKey = obligationKey(trigger.identity, requirement.identity, units);
  assert.equal(doc.spec.dcterms?.identifier, logicalKey, `wrong obligation key on ${id}`);
  if (doc.spec.commitment.dueAt !== undefined) instant(doc.spec.commitment.dueAt, 'duty deadline');
  return logicalKey;
}

function checkDecision(profile, id, fact, scope, type, activity, links, time) {
  const actor = objectOf(links, 'actor');
  const authority = objectOf(links, 'authorityBasis');
  assert(activity, `missing decision act on ${id}`);
  const act = recordFacts(profile, key(activity));
  assert.equal(key(act.actor), key(actor), `wrong authorised actor on ${id}`);
  assert.equal(instant(act.occurredAt, 'act time'), time, `wrong decision time on ${id}`);
  assert(instant(fact.recordedAt, 'record time') >= time, `record time precedes decision on ${id}`);
  assert(act.inputs?.some(pin => key(pin.ref) === key(authority)), `missing mandate input on ${id}`);
  const subjects = links.get('addresses').map(link => key(link.spec.object));
  for (const finding of outgoing(profile, id, 'reliesOn')) {
    const report = profile.records.get(finding);
    assert(instant(report.spec.commitment.assessedAt, 'assessment time') <= time &&
      (key(report.spec.prov.wasGeneratedBy) === key(activity) ||
       act.inputs.some(input => key(input.ref) === finding)), 'missing or later decision input');
  }
  const grants = profile.facts.mandates?.[key(authority)];
  assert(Array.isArray(grants) && grants.some(grant =>
    Array.isArray(grant?.types) && Array.isArray(grant.scopes) && Array.isArray(grant.subjects) &&
    key(grant.actor) === key(actor) && grant.types.includes(type) && grant.scopes.includes(scope) &&
    subjects.every(subject => grant.subjects.some(ref => key(ref) === subject)) &&
    instant(grant.from, 'mandate start') <= time &&
    (grant.until === undefined || time < instant(grant.until, 'mandate end'))),
  `no mandate authority for ${id}`);
}

function checkCoverage(profile, id, doc, links, capacity) {
  const duty = resolve(profile.records, objectOf(links, 'covers'), 'Obligation');
  const undertaking = pinOf(profile, links.get('undertaking')[0]);
  const attachment = pinOf(profile, links.get('attachmentBasis')[0]);
  const logicalKey = coverageKey(duty.spec.dcterms?.identifier, undertaking.identity, capacity, attachment.identity);
  assert.equal(doc.spec.dcterms?.identifier, logicalKey, `wrong coverage key on ${id}`);
  assert.equal(doc.spec.commitment.attachmentKey, logicalKey, `wrong attachment key on ${id}`);
  assert(!profile.coverage.has(logicalKey), `duplicate logical coverage on ${id}`);
  profile.coverage.set(logicalKey, doc);
  const previous = objectOf(links, 'previousCoverage');
  if (previous) {
    const priorLinks = profile.links.get(key(previous));
    for (const role of ['undertaking', 'covers']) {
      assert.equal(key(objectOf(links, role)), key(objectOf(priorLinks ?? new Map(), role)),
        `previous coverage has a different ${role} on ${id}`);
    }
    const prior = resolve(profile.records, previous, 'Coverage');
    assert.notEqual(prior.spec.dcterms?.identifier, logicalKey, `return needs a distinct previous coverage on ${id}`);
    assert.equal(key(prior.spec.commitment.responsibility), key(doc.spec.commitment.responsibility),
      `previous coverage has a different responsibility on ${id}`);
    const basisTime = basis => {
      const record = resolve(profile.records, basis, 'occurrence');
      const value = record.spec.commitment?.decidedAt ?? recordFacts(profile, key(basis)).occurredAt;
      return instant(value, 'attachment basis time');
    };
    assert(basisTime(attachment.ref) > basisTime(objectOf(priorLinks, 'attachmentBasis')),
      `previous coverage must have an earlier attachment basis on ${id}`);
  }
}

function checkEffect(profile, id, spec, links) {
  const starts = instant(spec.effectiveFrom, 'effect start');
  if (spec.effectiveUntil !== undefined) {
    assert(starts < instant(spec.effectiveUntil, 'effect end'), `empty effect interval on ${id}`);
  }
  const target = objectOf(links, 'affects');
  assert(target || text(spec.targetKey), `missing effect target on ${id}`);
  if (spec.targetKey === undefined) return;
  if (target) {
    const doc = resolve(profile.records, target);
    assert(['Obligation', 'Coverage'].includes(doc.kind), `nonlogical effect target on ${id}`);
    assert.equal(doc.spec.dcterms?.identifier, spec.targetKey, `inconsistent effect targets on ${id}`);
  }
  const parts = readKey(spec.targetKey);
  if (!target) {
    const origin = parts[0] === 'coverage' ? parts[4] : parts[1];
    assert(links.get('supportedBy').some(link =>
      JSON.stringify(pinOf(profile, link).identity) === JSON.stringify(origin)),
    `missing support from the effect target origin on ${id}`);
  }
}

function checkCommitment(profile, id, doc) {
  const fact = recordFacts(profile, id);
  const spec = doc.spec.commitment;
  assert(spec, `missing commitment group on ${id}`);
  const provenance = doc.spec.prov;
  resolve(profile.records, provenance?.wasAttributedTo, 'agent');
  const activity = provenance.wasGeneratedBy;
  if (activity) resolve(profile.records, activity, 'Activity');
  const links = checkLinks(profile, id, doc.kind, spec);
  const requireText = (...names) => {
    for (const name of names) assert(text(spec[name]), `missing or invalid ${name} on ${id}`);
  };
  const classified = (name, scheme) => concept(spec[name], 'commitment', scheme, name);

  switch (doc.kind) {
    case 'Requirement':
      requireText('triggerRule', 'unitRule', 'applicability', 'satisfactionRule', 'consequenceRule');
      classified('performanceMode', 'PerformanceModeScheme');
      break;
    case 'Obligation':
      return checkDuty(profile, id, doc, fact, links);
    case 'Commitment': {
      requireText('scopeTerms', 'acceptanceConditions', 'continuationTerms');
      const start = instant(spec.intakeFrom, 'intake start');
      if (spec.intakeUntil !== undefined) {
        assert(start < instant(spec.intakeUntil, 'intake end'), `empty intake on ${id}`);
      }
      const accepted = objectOf(links, 'acceptedByDecision');
      const decision = resolve(profile.records, accepted, 'Decision');
      const acceptanceLinks = profile.links.get(key(accepted)) ?? new Map();
      assert.equal(decision.spec.commitment.decisionType?.name.toLowerCase(), 'acceptance',
        `undertaking needs acceptance on ${id}`);
      assert.equal(key(objectOf(links, 'participant')), key(objectOf(acceptanceLinks, 'actor')),
        `acceptance participant mismatch on ${id}`);
      assert.equal(key(objectOf(links, 'underMandate')), key(objectOf(acceptanceLinks, 'authorityBasis')),
        `acceptance mandate mismatch on ${id}`);
      assert.equal(spec.scopeTerms, decision.spec.commitment.authorisedScope,
        `acceptance scope mismatch on ${id}`);
      break;
    }
    case 'Coverage':
      checkCoverage(profile, id, doc, links, classified('responsibility', 'ResponsibilityScheme'));
      break;
    case 'Determination': {
      requireText('question', 'reasoning');
      classified('outcome', 'OutcomeScheme');
      const assessed = instant(spec.assessedAt, 'assessment time');
      assert(instant(fact.recordedAt, 'record time') >= assessed, `record time precedes assessment on ${id}`);
      assert(instant(fact.evaluatedAt, 'time assessed') <= assessed, `assessment precedes time assessed on ${id}`);
      checkAssessment(profile, id, activity, links, assessed);
      break;
    }
    case 'Decision':
      requireText('authorisedScope');
      checkDecision(profile, id, fact, spec.authorisedScope, classified('decisionType', 'DecisionTypeScheme'),
        activity, links, instant(spec.decidedAt, 'decision time'));
      break;
    case 'Effect':
      classified('effectType', 'EffectTypeScheme');
      checkEffect(profile, id, spec, links);
      break;
  }
}

function checkCorrections(profile) {
  const identities = new Map();
  for (const [logicalKey, doc] of profile.duties) {
    const id = key(refOf(doc));
    const identity = JSON.stringify(profile.pins.get(id).identity);
    const prior = profile.facts.records[id].previousKey;
    if (prior !== undefined) {
      const previous = profile.duties.get(prior);
      assert(previous && prior !== logicalKey &&
        profile.links.get(id).get('relatedDuty')?.some(link => key(link.spec.object) === key(refOf(previous))),
      `explicit correction must retain its previous key and identify its replacement on ${id}`);
    }
    const related = identities.get(identity) ?? [];
    related.push({ logicalKey, prior });
    identities.set(identity, related);
  }
  for (const duties of identities.values()) {
    const roots = duties.filter(({ prior }) => !duties.some(({ logicalKey }) => logicalKey === prior));
    assert.equal(roots.length, 1, 'duty identity reused without an explicit correction');
    const seen = new Set([roots[0].logicalKey]);
    for (let next = roots[0]; next;) {
      const successors = duties.filter(({ prior }) => prior === next.logicalKey);
      assert(successors.length <= 1, 'ambiguous duty correction');
      next = successors[0];
      if (next) {
        assert(!seen.has(next.logicalKey), 'cyclic duty correction');
        seen.add(next.logicalKey);
      }
    }
    assert.equal(seen.size, duties.length, 'disconnected duty correction');
  }
}

export function validateCommitments(docs, facts) {
  const profile = { records: index(docs), links: new Map(), pins: new Map(), duties: new Map(), coverage: new Map(), facts };
  const statements = new Map();
  for (const [id, doc] of profile.records) {
    const required = Object.hasOwn(linksByKind, doc.kind);
    if (required || doc.apiVersion === commitment) {
      assert(required && doc.apiVersion === commitment, `wrong API group or commitment kind on ${id}`);
    }
    if (doc.apiVersion === context && doc.kind === 'Statement') statements.set(id, doc);
    if (required || facts.pins?.[id] && !statements.has(id)) bind(profile, id, refOf(doc));
    if (doc.apiVersion === prov && facts.records?.[id]) {
      if (doc.kind === 'Activity') checkActivity(profile, id, doc);
      else recordFacts(profile, id);
    }
  }
  checkStatements(profile, statements);
  for (const [id, doc] of profile.records) {
    if (doc.apiVersion !== commitment) continue;
    const logicalKey = checkCommitment(profile, id, doc);
    if (logicalKey) {
      assert(!profile.duties.has(logicalKey), `duplicate logical obligation on ${id}`);
      profile.duties.set(logicalKey, doc);
    }
  }
  checkCorrections(profile);
  profile.memberships = membershipIndex(profile);
  return profile;
}

// Compare addresses without altering display spelling or folding stable IDs.
export const comparablePin = pin => ({ ...pin, ref: key(pin.ref) });

export function comparableMembership(row) {
  const result = { ...row };
  for (const field of ['item', 'trigger', 'rule', 'policy', 'terms', 'acceptance']) {
    result[field] = comparablePin(row[field]);
  }
  return result;
}

// Index the independently supplied custody facts once, separately from the
// manifest's lookup. Exact duplicate publications can share an identity.
function membershipIndex(profile) {
  const identities = new Map();
  const index = new Map();
  for (const row of profile.facts.memberships ?? []) {
    stableIdentity(row.identity, 'membership');
    const id = JSON.stringify(row.identity);
    const comparable = comparableMembership(row);
    if (identities.has(id)) assert.deepEqual(comparable, identities.get(id), 'conflicting membership identity');
    identities.set(id, comparable);
    const pair = JSON.stringify([row.duty, row.undertaking]);
    if (index.has(pair)) assert.deepEqual(comparable, comparableMembership(index.get(pair)), 'ambiguous membership');
    else index.set(pair, row);
  }
  return index;
}

// The review cases cite independent expected pins, including a Statement *itself*.
// The links index instead stores the pin of that Statement's object.
export function checkedAddress(profile, pin) {
  comparePin(profile, pin.ref, pin, 'review input');
  return key(pin.ref);
}

export function outgoing(profile, id, role) {
  return (profile.links.get(id)?.get(role) ?? []).map(link => key(link.spec.object));
}

function checkAssessment(profile, id, activity, links, assessed) {
  assert(activity, 'missing assessment act');
  const act = recordFacts(profile, key(activity));
  assert.equal(key(act.actor), key(objectOf(links, 'assessor')), 'wrong assessment actor');
  assert.equal(instant(act.occurredAt, 'act time'), assessed, 'wrong assessment act time');
  const target = key(objectOf(links, 'assesses'));
  if (profile.records.get(target).kind === 'Obligation') {
    assert.equal(key(objectOf(links, 'criterion')), outgoing(profile, target, 'arisesUnder')[0],
      'wrong assessment criterion');
  }
  for (const evidence of outgoing(profile, id, 'examined')) {
    const record = profile.records.get(evidence);
    if (record.apiVersion === context && record.kind === 'Statement') continue;
    assert(act.inputs.some(pin => key(pin.ref) === evidence), 'missing examined input');
    assert(instant(recordFacts(profile, evidence).recordedAt, 'evidence entry') <= assessed,
      'assessment precedes evidence');
  }
  for (const other of outgoing(profile, id, 'challenges')) {
    assert.equal(outgoing(profile, other, 'assesses')[0], target, 'wrong challenge target');
    const claim = outgoing(profile, id, 'examined').filter(evidence => {
      const record = profile.records.get(evidence);
      return record.apiVersion === context && record.kind === 'Statement';
    });
    assert(claim.length === 1 && outgoing(profile, other, 'examined').includes(claim[0]),
      'expected the challenged claim Statement');
  }
}
