// Replays the synthetic Orders policy. The profile has already verified references,
// revisions, provenance, graphs and mandate grants against the supplied facts.
import assert from 'node:assert/strict';
import { key } from './memory-profile.js';
import { available, instant, outgoing } from './commitment-profile.js';
import { custodyHistory } from './commitment-inclusion.js';

const addressOf = ({ apiVersion, kind, metadata: { namespace, name } }) =>
  key({ apiVersion, kind, namespace, name });
const typeOf = (doc, property) => doc.spec.commitment[property].name.toLowerCase();
const scopeOf = doc => doc.spec.commitment.authorisedScope;
const logicalKeyOf = doc => doc.spec.dcterms?.identifier;
const sorted = values => [...new Set(values)].sort();
const samePin = (expected, found) => expected && found && key(expected.ref) === key(found.ref) &&
  expected.revision === found.revision && expected.identity?.[0] === found.identity[0] &&
  expected.identity?.[1] === found.identity[1];
const ordersRevision = (pin, name) =>
  pin?.identity[0] === 'urn:example:orders' && pin.identity[1] === name && pin.revision === '1';

export function historyAt(profile, duty, validAt, recordedBy) {
  const at = instant(validAt, 'valid time');
  const cutoff = instant(recordedBy, 'record cutoff');
  const empty = state => ({ state, holders: { accountability: [], performance: [] },
    periods: [], effects: [], exceptions: [], evidence: [] });
  if (profile.facts.custody) {
    const result = custodyHistory(profile, duty, at, cutoff, empty);
    if (result) return result;
  }
  const dutyRecord = profile.duties.get(duty);
  assert(dutyRecord, 'unknown obligation key');
  const { records, pins, facts } = profile;
  const related = (id, role) => outgoing(profile, id, role);
  const one = (id, role) => related(id, role)[0];
  const visible = id => available(profile, id, cutoff) && (!profile.permitted || profile.permitted(id));
  const occurred = id => instant(facts.records[id].occurredAt, 'occurrence time');
  const decided = id => instant(records.get(id).spec.commitment.decidedAt, 'decision time');
  const kindIs = (id, kind) => records.get(id)?.kind === kind;
  const hasSubjects = (decision, targetDuty) =>
    related(targetDuty, 'concerns').every(id => related(decision, 'addresses').includes(id));
  const actOf = id => key(records.get(id).spec.prov.wasGeneratedBy);
  const visibleDecision = id => kindIs(id, 'Decision') && visible(id) && visible(actOf(id)) &&
    visible(one(id, 'authorityBasis')) && visible(one(id, 'actor')) && related(id, 'addresses').every(visible);
  const authority = (decision, targetDuty) => visibleDecision(decision) &&
    one(decision, 'actor') === one(targetDuty, 'governingAuthority') && hasSubjects(decision, targetDuty);

  const dutyId = addressOf(dutyRecord);
  const trigger = one(dutyId, 'triggeredBy');
  const ruleId = one(dutyId, 'arisesUnder');
  const policy = one(ruleId, 'governedBy');
  const triggerIsDecision = kindIs(trigger, 'Decision');
  if (![dutyId, trigger, ruleId, policy, ...related(dutyId, 'concerns')].every(visible) ||
    (triggerIsDecision && !visibleDecision(trigger))) {
    return empty('unestablished');
  }
  const triggered = triggerIsDecision ? decided(trigger) : occurred(trigger);
  if (triggered > at) return empty('unestablished');

  const ruling = placementRuling(profile, visible);
  // This fixture's only adjudication-triggered duty is the alternative remedy.
  // Its presence in the graph cannot establish that the adjudicator ordered it.
  if (triggerIsDecision && typeOf(records.get(trigger), 'decisionType') === 'adjudication') {
    const prior = related(dutyId, 'relatedDuty');
    if (ruling?.outcome !== 'remedy' || ruling.decision !== trigger ||
      prior.length !== 1 || prior[0] !== ruling.subject || !visible(prior[0]) ||
      !samePin(facts.reconsideration.remedy, pins.get(dutyId))) return empty('unestablished');
  }

  const effectRecords = new Map();
  for (const [id, doc] of records) {
    if (doc.kind !== 'Effect' || !visible(id)) continue;
    const { effectiveFrom, effectiveUntil, targetKey } = doc.spec.commitment;
    const materialisedTarget = profile.coverage.get(targetKey) ?? profile.duties.get(targetKey);
    const target = one(id, 'affects') ?? (materialisedTarget && addressOf(materialisedTarget));
    const targetDuty = kindIs(target, 'Coverage') ? one(target, 'covers') : target;
    const start = instant(effectiveFrom, 'effect start');
    const end = effectiveUntil === undefined ? Infinity : instant(effectiveUntil, 'effect end');
    if (start > at || end <= at || targetDuty !== dutyId) continue;
    effectRecords.set(id, { id, target, start, end, type: typeOf(doc, 'effectType'),
      decision: one(id, 'followsDecision'), support: related(id, 'supportedBy'),
      revises: one(id, 'revisesEffect') });
  }

  // Every supported obligation for this fixture has its own pinned rule under Orders policy revision 1.
  const isPlan = ordersRevision(pins.get(ruleId), 'check-plan');
  const isPlacement = ordersRevision(pins.get(ruleId), 'place-record');
  const policyKnown = (isPlan || isPlacement) && ordersRevision(pins.get(policy), 'orders-policy-v1');
  const ruleScope = id => records.get(id)?.spec.commitment.applicability;
  function accepted(coverage, by) {
    const undertaking = one(coverage, 'undertaking');
    const acceptance = one(undertaking, 'acceptedByDecision');
    const coveredDuty = one(coverage, 'covers');
    const acceptanceTerms = records.get(undertaking)?.spec.commitment;
    if (!(visible(coverage) && visible(undertaking) && visibleDecision(acceptance) &&
      hasSubjects(acceptance, coveredDuty) &&
      scopeOf(records.get(acceptance)) === ruleScope(one(coveredDuty, 'arisesUnder')))) return;
    const time = decided(acceptance);
    const intakeStart = instant(acceptanceTerms.intakeFrom, 'intake start');
    const intakeEnd = acceptanceTerms.intakeUntil === undefined ? Infinity :
      instant(acceptanceTerms.intakeUntil, 'intake end');
    if (time < intakeStart || time >= intakeEnd || time > by) return;
    return [acceptance, actOf(acceptance), undertaking, one(acceptance, 'authorityBasis')];
  }

  function transfer(effect) {
    const { decision, support, target, start, type } = effect;
    const instruments = support.filter(id => Object.hasOwn(facts.transferTerms ?? {}, id));
    if (instruments.length !== 1 || !facts.records?.[instruments[0]] || !visibleDecision(decision) ||
      typeOf(records.get(decision), 'decisionType') !== 'transfer') return;
    const instrument = instruments[0];
    const terms = facts.transferTerms[instrument];
    const { incoming, outgoing, placement } = terms;
    if (!incoming?.ref || !outgoing?.ref || terms.effectiveAt === undefined) return;
    const successor = key(incoming.ref);
    const predecessor = key(outgoing.ref);
    const plan = one(successor, 'covers');
    const planRule = one(plan, 'arisesUnder');
    const planPolicy = one(planRule, 'governedBy');
    const transferAt = instant(terms.effectiveAt, 'transfer time');
    const detachAt = terms.outgoingUntil === undefined ? transferAt : instant(terms.outgoingUntil, 'overlap end');
    const acceptanceEvidence = accepted(successor, decided(decision));
    if (!(kindIs(instrument, 'Entity') && samePin(terms.decision, pins.get(decision)) &&
      samePin(incoming, pins.get(successor)) && samePin(outgoing, pins.get(predecessor)) &&
      successor !== predecessor && visible(predecessor) && visible(plan) && visible(planRule) &&
      ordersRevision(pins.get(planRule), 'check-plan') &&
      visible(planPolicy) && ordersRevision(pins.get(planPolicy), 'orders-policy-v1') &&
      scopeOf(records.get(decision)) === ruleScope(planRule) &&
      kindIs(successor, 'Coverage') && kindIs(predecessor, 'Coverage') &&
      one(predecessor, 'covers') === plan && one(successor, 'attachmentBasis') === decision &&
      typeOf(records.get(successor), 'responsibility') === 'performance' &&
      typeOf(records.get(predecessor), 'responsibility') === 'performance' &&
      authority(decision, plan) && decided(decision) <= transferAt && transferAt <= detachAt &&
      acceptanceEvidence && support.includes(acceptanceEvidence[0]))) return;
    const matches = type === 'attach' ? isPlan && target === successor && start === transferAt :
      type === 'detach' ? isPlan && target === predecessor && start === detachAt :
        type === 'discharge' && isPlacement && placement && target === key(placement.ref) &&
          samePin(placement, pins.get(target)) && authority(decision, target) && start === transferAt;
    if (matches) return { evidence: acceptanceEvidence, overlap: [predecessor, successor, detachAt] };
  }

  function justify(effect) {
    const { id, target, type, decision, support, start, revises } = effect;
    if (!(policyKnown && start >= triggered && visible(target) &&
      one(id, 'appliesRule') === ruleId && support.every(visible))) return;
    if (decision && (related(decision, 'reliesOn').length ||
      (facts.reconsideration?.decision && key(facts.reconsideration.decision.ref) === decision))) {
      const previous = effectRecords.get(revises);
      if (ruling?.decision !== decision || ruling.outcome !== type || ruling.prior !== revises ||
        target !== ruling.subject || !support.includes(revises) || !previous || !transfer(previous)) return;
      const evidence = ruling.findings;
      if (type === 'reopen' && start === decided(decision) && start > previous.start) return { evidence };
      if (type === 'invalidate' && start === previous.start) return { evidence };
      return;
    }
    if (revises && type !== 'invalidate') return;
    if (type === 'invalidate') {
      const earlier = effectRecords.get(revises);
      if (earlier && earlier.target === target && support.includes(revises) && authority(decision, dutyId) &&
        typeOf(records.get(decision), 'decisionType') === 'adjudication' &&
        scopeOf(records.get(decision)) === ruleScope(ruleId) && start === earlier.start) return { evidence: [] };
    } else if (type === 'attach' && isPlan && kindIs(target, 'Coverage') && !decision) {
      const evidence = accepted(target, start);
      if (evidence && evidence[0] === one(target, 'attachmentBasis') && support.includes(evidence[0]) &&
        support.includes(trigger) && decided(evidence[0]) === start) return { evidence };
    } else if (['attach', 'detach', 'discharge'].includes(type) && decision) {
      return transfer(effect);
    }
  }

  // Evaluate explicit revisions against the visible prefix. A revision itself can be revised.
  const revisions = new Map();
  for (const effect of effectRecords.values()) {
    if (!effectRecords.has(effect.revises)) continue;
    const by = revisions.get(effect.revises) ?? [];
    by.push(effect.id);
    revisions.set(effect.revises, by);
  }
  const visited = new Set();
  function checkRevision(id, path) {
    assert(!path.has(id), 'cyclic effect revision');
    if (visited.has(id)) return;
    path.add(id);
    for (const child of revisions.get(id) ?? []) checkRevision(child, path);
    path.delete(id);
    visited.add(id);
  }
  for (const id of effectRecords.keys()) checkRevision(id, new Set());

  const qualified = new Map();
  const result = empty('open');
  for (const effect of effectRecords.values()) {
    const justification = justify(effect);
    if (justification) qualified.set(effect.id, { ...effect, ...justification });
    else if (effect.type !== 'invalidate') result.exceptions.push(effect.id);
  }
  const active = new Map();
  function governs(id) {
    if (!active.has(id)) {
      active.set(id, qualified.has(id) &&
        !(revisions.get(id) ?? []).some(revision => qualified.get(revision)?.type === 'invalidate' && governs(revision)));
    }
    return active.get(id);
  }
  const effects = [...qualified.values()].filter(({ id }) => governs(id));
  const attachments = effects.filter(effect => effect.type === 'attach');
  const coverage = [];
  const evidence = [dutyId, ruleId, trigger, policy];
  const selected = [];
  for (const effect of effects) {
    if (effect.type === 'detach' &&
      !attachments.some(attach => attach.target === effect.target && attach.start <= effect.start)) {
      result.exceptions.push(effect.id);
      continue;
    }
    selected.push(effect.id);
    evidence.push(effect.target, ...effect.support, ...effect.evidence);
    if (effect.decision) evidence.push(effect.decision, actOf(effect.decision), one(effect.decision, 'authorityBasis'));
    if (effect.type === 'discharge' &&
      !effects.some(e => e.type === 'reopen' && e.revises === effect.id)) result.state = 'discharged';
    if (effect.type !== 'attach') continue;
    const endings = effects.filter(end => end.type === 'detach' && end.target === effect.target);
    if (endings.some(end => end.start <= effect.start)) result.state = 'conflict';
    if (!endings.some(end => end.start > effect.start)) coverage.push(effect);
  }
  for (const effect of coverage) {
    const record = records.get(effect.target);
    const role = typeOf(record, 'responsibility');
    const holder = records.get(one(one(effect.target, 'undertaking'), 'participant'));
    result.holders[role].push(holder.metadata.name);
    result.periods.push(logicalKeyOf(record));
  }
  const performance = coverage.filter(effect => typeOf(records.get(effect.target), 'responsibility') === 'performance');
  for (const [index, first] of performance.entries()) {
    for (const second of performance.slice(index + 1)) {
      if (![first, second].some(({ overlap }) => overlap && at < overlap[2] &&
        [first.target, second.target].every(target => overlap.slice(0, 2).includes(target)) &&
        first.target !== second.target)) result.state = 'conflict';
    }
  }
  result.periods = sorted(result.periods);
  result.effects = sorted(selected);
  result.exceptions = sorted(result.exceptions);
  result.evidence = sorted(evidence);
  for (const role of Object.keys(result.holders)) result.holders[role] = sorted(result.holders[role]);
  return result;
}

// The placement ruling is a supplied alternative, independently of the Effect
// claiming to implement it. No finding alone carries the adjudicator's authority.
export function placementRuling(profile, visible) {
  const { reconsideration: terms } = profile.facts;
  if (!['invalidate', 'reopen', 'remedy'].includes(terms?.outcome) || !terms.decision ||
    !terms.rule || !terms.policy || !terms.prior || !Array.isArray(terms.findings) ||
    !visible(key(terms.decision.ref))) return;
  const { records, pins } = profile;
  const decision = key(terms.decision.ref);
  const prior = key(terms.prior.ref);
  const rule = key(terms.rule.ref);
  const policy = key(terms.policy.ref);
  const subject = outgoing(profile, prior, 'affects')[0];
  const one = (id, role) => outgoing(profile, id, role)[0];
  const findings = terms.findings.map(pin => key(pin.ref)).sort();
  const basis = [terms.decision, terms.prior, terms.rule, terms.policy, ...terms.findings];
  if (!basis.every(pin => visible(key(pin.ref)) && samePin(pin, pins.get(key(pin.ref)))) ||
    !ordersRevision(pins.get(rule), 'place-record') || !ordersRevision(pins.get(policy), 'orders-policy-v1') ||
    one(rule, 'governedBy') !== policy || one(subject, 'arisesUnder') !== rule ||
    one(prior, 'appliesRule') !== rule || typeOf(records.get(prior), 'effectType') !== 'discharge' ||
    typeOf(records.get(decision), 'decisionType') !== 'adjudication' ||
    !visible(one(decision, 'authorityBasis')) || !visible(key(records.get(decision).spec.prov.wasGeneratedBy)) ||
    !visible(one(decision, 'actor')) || !outgoing(profile, decision, 'addresses').every(visible) ||
    one(decision, 'actor') !== one(subject, 'governingAuthority') ||
    one(decision, 'addresses') !== one(subject, 'concerns') ||
    scopeOf(records.get(decision)) !== records.get(rule).spec.commitment.applicability) return;
  const relied = outgoing(profile, decision, 'reliesOn');
  if (relied.length !== 2 || findings.length !== 2 ||
    !findings.every(id => relied.includes(id) && one(id, 'assesses') === subject &&
      visible(one(id, 'assessor')) && one(id, 'assessor') !== one(decision, 'actor') &&
      visible(key(records.get(id).spec.prov.wasGeneratedBy)) && outgoing(profile, id, 'examined').every(visible)) ||
    !findings.some(id => outgoing(profile, id, 'challenges').some(other =>
      other !== id && findings.includes(other)))) return;
  return { decision, findings, subject, prior, outcome: terms.outcome };
}
