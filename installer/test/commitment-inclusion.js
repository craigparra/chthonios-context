// Offline custody example. Compare the supplied final allocations, never reserve space.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { key } from './memory-profile.js';
import { comparableMembership, comparablePin, instant, obligationKey, coverageKey } from './commitment-profile.js';

const address = ({ apiVersion, kind, metadata: { namespace, name } }) =>
  key({ apiVersion, kind, namespace, name });
const object = (profile, id, role) => key(profile.links.get(id).get(role)[0].spec.object);
const at = value => instant(value, 'custody time');
const verified = new WeakMap();
const manifests = new WeakMap();
const byPair = (duty, undertaking) => JSON.stringify([duty, undertaking]);

function select(profile, expected, cutoff, source) {
  const { facts, links } = profile;
  const { item, undertaking, duty } = expected;
  if (source.kind === 'statements') {
    const statement = links.get(undertaking)?.get('includesItem')?.find(link =>
      key(link.spec.object) === key(item.ref));
    if (!statement) return;
    const id = address(statement);
    const fact = facts.records[id];
    if (!fact || at(fact.recordedAt) > cutoff) return;
    assert.equal(key(fact.graph), key(statement.spec.context));
    const annotation = statement.metadata.annotations['commitment.chthonios.org/membership'];
    if (!annotation) return;
    assert.deepEqual(comparableMembership(JSON.parse(annotation)), comparableMembership(expected), 'misbound item Statement');
    assert.equal(expected.reservation.outcome, 'won', 'inclusion requires a winning reservation');
    return { source: id, recordedAt: fact.recordedAt };
  }
  assert.equal(source.kind, 'manifest');
  if (!source.manifest || !facts.manifest || at(facts.manifest.recordedAt) > cutoff) return;
  const digest = createHash('sha256').update(source.manifest).digest('hex');
  assert.equal(digest, facts.manifest.sha256, 'unverified manifest');
  if (manifests.get(profile.facts)?.digest !== digest) {
    manifests.set(profile.facts, { digest, content: JSON.parse(source.manifest) });
  }
  const { rows, byItem } = manifests.get(profile.facts).content;
  const indices = byItem[JSON.stringify(item.identity)] ?? [];
  let selected;
  for (const index of indices) {
    const row = rows[index];
    assert(Number.isSafeInteger(index) && row, 'invalid row index');
    assert.deepEqual(comparablePin(row.item), comparablePin(item), 'stale item lookup');
    const trusted = profile.memberships.get(byPair(row.duty, row.undertaking));
    assert(trusted, 'misbound membership');
    assert.deepEqual(comparableMembership(row), comparableMembership(trusted), 'misbound membership');
    if (row.duty !== duty || row.undertaking !== undertaking) continue;
    selected = { source: digest, index, recordedAt: facts.manifest.recordedAt };
  }
  return selected;
}

export function inclusionAt(profile, duty, undertaking, recordedBy, source) {
  const cutoff = at(recordedBy);
  const unknown = { duty, undertaking, pins: {}, outcome: 'insufficient',
    coverageKey: null, attachedAt: null, shortfall: false };
  const { facts, records } = profile;
  const row = profile.memberships.get(byPair(duty, undertaking));
  if (!row) return unknown;
  const provenance = select(profile, row, cutoff, source);
  if (!provenance) return unknown;
  const { identity, reservation, qualifiedAt, item, trigger, rule, policy, terms, acceptance } = row;
  const pins = structuredClone({ item, trigger, rule, policy, terms, acceptance });
  const mandate = object(profile, undertaking, 'underMandate');
  const actor = object(profile, undertaking, 'participant');
  const decision = records.get(key(acceptance.ref));
  const act = key(decision.spec.prov.wasGeneratedBy);
  const evidence = [...Object.values(pins).map(pin => key(pin.ref)), mandate, act, actor];
  if (evidence.some(id => !facts.records[id] || at(facts.records[id].recordedAt) > cutoff)) return unknown;
  for (const pin of Object.values(pins)) {
    assert.deepEqual(comparablePin(profile.pins.get(key(pin.ref))), comparablePin(pin),
      'wrong governing or item pin');
  }
  assert.equal(key(terms.ref), undertaking);
  assert.equal(key(rule.ref), facts.custody.rule);
  assert.equal(key(policy.ref), facts.custody.policy);
  assert.equal(key(policy.ref), object(profile, key(rule.ref), 'governedBy'));
  assert.equal(key(acceptance.ref), object(profile, undertaking, 'acceptedByDecision'));
  assert.equal(key(policy.ref), object(profile, key(acceptance.ref), 'addresses'));
  assert.deepEqual(facts.unitRoles[key(rule.ref)], ['item']);
  assert.equal(duty, obligationKey(trigger.identity, rule.identity, [['item', item.identity]]));
  const occurrence = facts.records[key(trigger.ref)];
  assert(occurrence.inputs.some(input => key(input.ref) === key(item.ref)), 'item outside submission');
  const contract = records.get(undertaking).spec.commitment;
  assert.equal(contract.scopeTerms, records.get(key(rule.ref)).spec.commitment.applicability);
  assert.equal(contract.acceptanceConditions,
    'Final reservation under ' + terms.identity[1] + ' for a programme submission.');
  const time = at(qualifiedAt);
  if (time > cutoff || time < at(occurrence.occurredAt) || time < at(decision.spec.commitment.decidedAt)) return unknown;
  const visible = (facts.reservations ?? []).filter(entry => at(entry.recordedAt) <= cutoff);
  const allocations = visible.filter(entry => entry.slot === reservation.slot);
  const winners = allocations.filter(entry => entry.outcome === 'won');
  assert(new Set(winners.map(entry => JSON.stringify(entry.identity))).size <= 1, 'conflicting winners');
  const matches = visible.filter(entry => JSON.stringify(entry.identity) === JSON.stringify(identity));
  if (!matches.length || !['won', 'rejected'].includes(reservation.outcome)) return unknown;
  for (const entry of matches) {
    assert(entry.slot === reservation.slot && entry.duty === duty &&
      entry.undertaking === undertaking && at(entry.at) === time &&
      entry.outcome === reservation.outcome, 'conflicting allocation');
  }
  assert.equal(reservation.slot, terms.identity[1] + '-last');
  const included = reservation.outcome === 'won' && time >= at(contract.intakeFrom) &&
    time < at(contract.intakeUntil);
  const shortage = facts.shortfall;
  const result = { ...unknown, pins, outcome: included ? 'included' : 'excluded' };
  if (included) {
    result.coverageKey = coverageKey(duty, terms.identity, 'performance', identity);
    result.attachedAt = qualifiedAt;
    result.shortfall = shortage?.undertaking === undertaking && at(shortage.from) <= cutoff &&
      at(shortage.recordedAt) <= cutoff;
  }
  verified.set(result, { records, facts, snapshot: structuredClone(result), evidence, provenance,
    available: Math.max(at(provenance.recordedAt), time, Math.min(...matches.map(entry => at(entry.recordedAt))),
      ...evidence.map(id => at(facts.records[id].recordedAt))) });
  return result;
}

export function withInclusion(profile, inclusion) {
  const proof = verified.get(inclusion);
  assert(proof && proof.records === profile.records && proof.facts === profile.facts, 'unverified inclusion');
  assert.deepEqual(proof.snapshot, inclusion, 'altered inclusion');
  const inclusions = new Map(profile.inclusions);
  const pair = byPair(inclusion.duty, inclusion.undertaking);
  const sources = new Map(inclusions.get(pair));
  sources.set(proof.provenance.source, proof);
  inclusions.set(pair, sources);
  return { ...profile, inclusions };
}

function anniversary(when, years) {
  const date = new Date(when);
  return date.setUTCFullYear(date.getUTCFullYear() + years);
}

// The commission's revision 2 is a supplied policy fact. Replacement and
// supplementation are counterfactual alternatives to the ordinary amendment.
function retention(profile, duty, start, valid, cutoff) {
  const { authority, change } = profile.facts.custody;
  const original = { until: anniversary(start, 7), linked: [] };
  if (!change || at(change.recordedAt) > cutoff || at(change.effectiveFrom) > valid) return original;
  assert.deepEqual(comparablePin(change.authority), comparablePin(profile.pins.get(authority)));
  assert.equal(change.revision, '2');
  assert.equal(change.years, 10);
  if (change.mode === 'amend') return { ...original, until: anniversary(start, change.years) };
  assert(['replace', 'supplement'].includes(change.mode));
  const [, , rule, units] = JSON.parse(duty);
  const successor = obligationKey(change.occurrence, rule, units);
  assert.notEqual(successor, duty);
  return { until: change.mode === 'replace' ? at(change.effectiveFrom) : original.until,
    linked: [{ mode: change.mode, prior: duty, duty: successor }] };
}

function materialised(profile, proof, until, cutoff) {
  const { coverageKey, attachedAt, pins, undertaking } = proof.snapshot;
  const record = profile.coverage.get(coverageKey);
  if (!record) return;
  const id = address(record);
  const visible = id => at(profile.facts.records[id].recordedAt) <= cutoff;
  const basis = object(profile, id, 'attachmentBasis');
  if (!visible(id) || !visible(basis) || !visible(object(profile, id, 'covers'))) return;
  assert.equal(object(profile, id, 'undertaking'), undertaking);
  for (const [effect, doc] of profile.records) {
    if (doc.kind !== 'Effect' || doc.spec.commitment.targetKey !== coverageKey || !visible(effect)) continue;
    const spec = doc.spec.commitment;
    assert.equal(spec.effectType.name.toLowerCase(), 'attach');
    assert.equal(at(spec.effectiveFrom), at(attachedAt), 'attachment moved');
    assert.equal(at(spec.effectiveUntil), until, 'attachment end changed');
    assert.equal(object(profile, effect, 'appliesRule'), key(pins.rule.ref));
    const support = profile.links.get(effect).get('supportedBy').map(link => key(link.spec.object));
    assert(support.includes(basis) && support.includes(key(pins.trigger.ref)), 'missing original support');
    if (support.every(visible)) return effect;
  }
}

// Only the two demo custody allocations and their placement rule use this replay.
export function custodyHistory(profile, duty, valid, cutoff, empty) {
  const { facts, records, memberships } = profile;
  const { rule, placement, policy, authority } = facts.custody;
  const doc = profile.duties.get(duty);
  const remedial = doc && object(profile, address(doc), 'arisesUnder') === placement;
  const original = remedial ? records.get(object(profile, address(doc), 'relatedDuty')).spec.dcterms.identifier : duty;
  const candidates = [...memberships.values()].filter(row => row.duty === original);
  if (!candidates.length) return;
  const { trigger, item } = candidates[0];
  const prerequisites = [key(trigger.ref), key(item.ref), rule, policy, authority];
  if (remedial) prerequisites.push(placement, address(doc), object(profile, address(doc), 'relatedDuty'));
  if (prerequisites.some(id => !facts.records[id] || at(facts.records[id].recordedAt) > cutoff)) {
    return empty('unestablished');
  }
  const start = at(facts.records[key(trigger.ref)].occurredAt);
  if (start > valid) return empty('unestablished');
  const { until, linked } = retention(profile, original, start, valid, cutoff);
  const result = empty('open');
  result.linked = linked;
  result.evidence = prerequisites;
  result.holders.accountability.push(records.get(authority).metadata.name);
  let uncertain = false;
  let rejectedAt = Infinity;
  let placedAt = Infinity;
  for (const row of candidates) {
    const sources = profile.inclusions?.get(byPair(original, row.undertaking));
    const proof = [...(sources?.values() ?? [])]
      .filter(p => p.available <= cutoff &&
        (!profile.permittedEvidence || profile.permittedEvidence(p.provenance.source)))
      .sort((a, b) => a.available - b.available || a.provenance.source.localeCompare(b.provenance.source))[0];
    if (!proof) {
      uncertain = true;
      continue;
    }
    // A known later start can establish the absence of coverage at rejection.
    const { snapshot, evidence, provenance } = proof;
    result.evidence.push(...evidence, provenance.source);
    if (at(row.qualifiedAt) > valid) continue;
    if (snapshot.outcome !== 'included') {
      if (row.reservation.outcome === 'rejected') rejectedAt = Math.min(rejectedAt, at(row.qualifiedAt));
      continue;
    }
    placedAt = Math.min(placedAt, at(snapshot.attachedAt));
    const terms = records.get(row.undertaking).spec.commitment.continuationTerms;
    const follows = terms === 'Follow the applicable retention period, including extensions.';
    assert(follows || terms === 'Seven years from submission.', 'unrecognised continuation');
    const end = follows ? until : anniversary(start, 7);
    if (remedial || valid >= end || valid >= until) continue;
    result.periods.push(snapshot.coverageKey);
    result.holders.performance.push(records.get(object(profile, row.undertaking, 'participant')).metadata.name);
    const effect = materialised(profile, proof, end, cutoff);
    if (effect) result.effects.push(effect);
  }
  if (remedial) {
    const required = records.get(rule).spec.commitment.consequenceRule ===
      'The commission must secure placement for an uncovered item.';
    if (!required || uncertain || !Number.isFinite(rejectedAt) || placedAt <= rejectedAt ||
        object(profile, placement, 'governedBy') !== policy ||
        object(profile, address(doc), 'concerns') !== key(item.ref) ||
        object(profile, address(doc), 'triggeredBy') !== key(trigger.ref)) return empty('unestablished');
    if (Number.isFinite(placedAt)) result.state = 'discharged';
  } else if (valid >= until) {
    result.state = 'ended';
  } else if (!result.periods.length) {
    result.exceptions.push(uncertain ? 'unestablished' : 'gap');
  }
  result.evidence = [...new Set(result.evidence)].sort();
  return result;
}
