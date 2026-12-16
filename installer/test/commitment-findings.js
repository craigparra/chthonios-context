// Offline projections of the supplied cases. Current service grants are test
// inputs. No policy execution, authorisation service or formation worker here.
import assert from 'node:assert/strict';
import { key } from './memory-profile.js';
import { available, checkedAddress, instant, outgoing } from './commitment-profile.js';
import { historyAt, placementRuling } from './commitment-history.js';

const address = ({ apiVersion, kind, metadata: { namespace, name } }) =>
  key({ apiVersion, kind, namespace, name });
const time = value => instant(value, 'review time');
const one = (p, id, role) => outgoing(p, id, role)[0];
const type = (p, id, field) => p.records.get(id).spec.commitment[field].name.toLowerCase();
const inScope = (grant, duty) => Array.isArray(grant?.scopes) && grant.scopes.includes(duty);

// Check graph, record, relationship and dependency visibility before replay.
// Hidden decisions and dependent effects must not contribute even exceptions.
function access(p, duty, cutoff, grants) {
  const { read, reader, purpose, now } = grants;
  const allowed = inScope(read, duty) && reader === read.actor && reader && purpose === 'review' &&
    purpose === read.purpose && read.keys instanceof Set &&
    (!read.from || time(read.from) <= time(now)) && (!read.until || time(now) < time(read.until));
  const visible = id => allowed && read.keys.has(id) && available(p, id, cutoff);
  const direct = id => {
    if (!visible(id)) return false;
    const graph = p.facts.records[id]?.graph ?? p.records.get(id).spec.context;
    return !graph || visible(key(graph));
  };
  const statuses = new Map();
  for (const [id, doc] of p.records) {
    if (doc.kind === 'Statement' && doc.spec.predicate.namespace === 'context' &&
      doc.spec.predicate.name.toLowerCase() === 'status') statuses.set(key(doc.spec.subject), id);
  }
  const memo = new Map();
  function permitted(id) {
    if (!direct(id)) return false;
    if (memo.has(id)) return memo.get(id);
    memo.set(id, false);
    const { spec, kind } = p.records.get(id);
    const refs = [spec.prov?.wasGeneratedBy, spec.prov?.wasAttributedTo, spec.prov?.wasAssociatedWith,
      spec.prov?.used].flat().filter(Boolean);
    if (kind === 'Statement') {
      if (!direct(statuses.get(id))) return false;
      refs.push(spec.subject, spec.object);
    }
    for (const [role, links] of p.links.get(id) ?? []) {
      // A publication is an optional source of membership, not a prerequisite of the undertaking.
      if (role === 'includesItem') continue;
      for (const link of links) {
        const statement = address(link);
        if (!direct(statement) || !direct(statuses.get(statement))) return false;
        refs.push(link.spec.object);
      }
    }
    const result = refs.every(ref => permitted(key(ref)));
    memo.set(id, result);
    return result;
  }
  // Only a verified inclusion can supply a digest. Its access grant is independent
  // of the resources that the manifest cites.
  const permittedEvidence = id => id === p.facts.manifest?.sha256
    ? allowed && read.keys.has(id) && time(p.facts.manifest.recordedAt) <= cutoff
    : permitted(id);
  return { direct, permitted, permittedEvidence };
}

function handler(p, duty, history, grants, permitted) {
  const { handle, now } = grants;
  const { permission } = p.facts;
  if (!permission || !inScope(handle, duty) || handle.operation !== 'repair' ||
    handle.actor !== key(permission.actor) || !permitted(handle.actor) ||
    !history.holders.performance.includes(p.records.get(handle.actor).metadata.name)) return null;
  return [permission, handle].every(g => time(g.from) <= time(now) &&
    (!g.until || time(now) < time(g.until))) ? handle.actor : null;
}

function describe(p, id) {
  const { commitment, prov } = p.records.get(id).spec;
  const criterion = one(p, id, 'criterion');
  const policy = one(p, criterion, 'governedBy');
  return { id, question: commitment.question, reasoning: commitment.reasoning,
    assessedAt: commitment.assessedAt, evaluatedAt: p.facts.records[id].evaluatedAt,
    outcome: type(p, id, 'outcome'), assessor: one(p, id, 'assessor'), activity: key(prov.wasGeneratedBy),
    criterion, policy, revision: p.pins.get(policy).revision, evidence: outgoing(p, id, 'examined').sort() };
}

export function reviewAt(profile, duty, validAt, recordedBy, grants) {
  const { permitted, direct, permittedEvidence } = access(profile, duty, time(recordedBy), grants);
  const record = profile.duties.get(duty);
  const target = record && address(record);
  const hidden = { history: { state: 'unestablished' }, findings: [], conflict: false, handler: null };
  if (!target || !permitted(target)) return hidden;
  const history = historyAt({ ...profile, permitted, permittedEvidence }, duty, validAt, recordedBy);
  if (!history.evidence.every(permittedEvidence) || !history.effects.every(permitted)) return hidden;
  const findings = [];
  let gap = false;
  for (const [id, doc] of profile.records) {
    if (doc.kind !== 'Determination' || !direct(id) || one(profile, id, 'assesses') !== target ||
      time(profile.facts.records[id].evaluatedAt) > time(validAt)) continue;
    if (permitted(id)) findings.push(describe(profile, id));
    else if (profile.links.get(id).get('examined').some(link =>
      direct(address(link)) && !permitted(key(link.spec.object)))) gap = true;
  }
  if (gap) history.exceptions.push('insufficient');
  findings.sort((a, b) => time(a.assessedAt) - time(b.assessedAt) || a.id.localeCompare(b.id));
  const settlement = placementRuling(profile, permitted);
  const conflict = findings.some(a => findings.some(b =>
    a.outcome === 'satisfied' && b.outcome === 'unsatisfied' && a.criterion === b.criterion &&
    a.question === b.question && time(a.evaluatedAt) === time(b.evaluatedAt) &&
    !(settlement?.findings.includes(a.id) && settlement.findings.includes(b.id))));
  return { history, findings, conflict, handler: handler(profile, duty, history, grants, permitted) };
}

// In this inventory example the register proves the omission. A missing
// register, assessment or notice is insufficient to establish the breach.
export function annualAt(p, validAt, recordedBy) {
  const at = time(validAt);
  const cutoff = time(recordedBy);
  const terms = p.facts.annual;
  const visible = id => available(p, id, cutoff);
  const known = pin => {
    if (!pin) return false;
    const id = checkedAddress(p, pin);
    return visible(id) && (p.records.get(id).kind !== 'Activity' || visible(key(p.facts.records[id].actor)));
  };
  const event = pin => time(p.facts.records[key(pin.ref)].occurredAt);
  const duty = checkedAddress(p, terms.duty);
  const rule = checkedAddress(p, terms.rule);
  const due = time(p.records.get(duty).spec.commitment.dueAt);
  const result = { state: 'open', status: 'insufficient', effects: [] };
  const assessment = (pin, evidence, outcome) => {
    if (!known(pin) || !known(evidence)) return false;
    const finding = describe(p, key(pin.ref));
    return visible(finding.activity) && visible(finding.assessor) && finding.outcome === outcome &&
      finding.criterion === rule && one(p, finding.id, 'assesses') === duty &&
      finding.evidence.includes(key(evidence.ref));
  };
  if (![terms.duty, terms.rule, terms.policy].every(known) ||
    !visible(one(p, duty, 'triggeredBy')) || !outgoing(p, duty, 'concerns').every(visible) ||
    one(p, rule, 'governedBy') !== key(terms.policy.ref) ||
    !assessment(terms.finding, terms.omission, 'unsatisfied') ||
    time(p.facts.records[key(terms.finding.ref)].evaluatedAt) !== due) return result;
  let deadline = due;
  if (!Number.isInteger(terms.graceDays) || terms.graceDays < 0) return result;
  if (terms.graceDays) {
    if (!known(terms.notice) || event(terms.notice) < due ||
      !p.facts.records[key(terms.notice.ref)].inputs.some(pin => key(pin.ref) === key(terms.omission.ref))) return result;
    deadline = event(terms.notice) + terms.graceDays * 86400000;
  }
  // The January register proves only the original omission. The trusted
  // first-performance record can establish a longer interval retrospectively.
  const completion = known(terms.performance) ? p.facts.records[key(terms.performance.ref)] : undefined;
  const completedAt = completion ? time(completion.occurredAt) : Infinity;
  const performed = completedAt <= at;
  const first = completion?.firstPerformanceOf === p.records.get(duty).spec.dcterms.identifier;
  if (performed && completedAt <= deadline) result.status = 'timely';
  else if (at < deadline) result.status = 'pending';
  else if (deadline === due || (first && completedAt > deadline)) {
    result.status = 'breach';
    result.effects.push('breach');
  }
  if (!performed) return result;
  if (result.status === 'breach') result.effects.push('cure');
  const verified = assessment(terms.verification, terms.inventory, 'satisfied') &&
    key(p.records.get(key(terms.inventory.ref)).spec.prov.wasGeneratedBy) === key(terms.performance.ref) &&
    time(p.records.get(key(terms.verification.ref)).spec.commitment.assessedAt) <= at;
  const decision = terms.decision && key(terms.decision.ref);
  const disposition = p.records.get(decision);
  const decided = verified && known(terms.decision) &&
    visible(key(disposition.spec.prov.wasGeneratedBy)) && visible(one(p, decision, 'actor')) &&
    visible(one(p, decision, 'authorityBasis')) && outgoing(p, decision, 'addresses').every(visible) &&
    type(p, decision, 'decisionType') === 'disposition' &&
    one(p, decision, 'addresses') === duty && one(p, decision, 'reliesOn') === key(terms.verification.ref) &&
    disposition.spec.commitment.authorisedScope === p.records.get(rule).spec.commitment.applicability &&
    time(disposition.spec.commitment.decidedAt) <= at;
  if ({ performance: performed, verification: verified, decision: decided }[terms.condition] === true) {
    result.state = 'discharged';
    result.effects.push('discharge');
  }
  return result;
}

export function sufficient(p, mode, contributions) {
  const cases = p.facts.copies;
  const rule = checkedAddress(p, cases[mode]);
  assert.equal(type(p, rule, 'performanceMode'), mode);
  const delivered = contributions.map(({ actor, part }) => [checkedAddress(p, actor), part]);
  const supplied = ({ actor, part }) => delivered.some(([id, value]) =>
    id === checkedAddress(p, actor) && part === value);
  const required = mode === 'joint' ? cases.parts : cases.complete;
  assert.equal(new Set(required.map(copy => checkedAddress(p, copy.actor))).size, 2);
  return mode === 'alternative' ? required.some(supplied) : required.every(supplied);
}

// Compare the already recorded outcomes of the two perspectives. A publication
// is evidence of its source, never a new occurrence or a fresh interpretation.
export function acceptanceAt(p, recordedBy, grants) {
  const c = p.facts.comparison;
  const scope = p.records.get(checkedAddress(p, c.review)).spec.dcterms.identifier;
  const { permitted } = access(p, scope, time(recordedBy), grants);
  const gap = { gap: 'unresolved' };
  const subject = checkedAddress(p, c.acceptance);
  if (!permitted(subject)) return gap;
  const sourceId = pin => {
    assert.equal(checkedAddress(p, pin), subject, 'different acceptance source');
    return JSON.stringify(pin.identity);
  };
  const acceptanceIds = c.publications.map(publication => sourceId(publication.source));
  const activated = checkedAddress(p, c.activation);
  const policy = checkedAddress(p, c.current);
  const eligible = permitted(activated) && p.facts.records[activated].inputs.some(pin => key(pin.ref) === policy);
  const policyEntries = [];
  const perspectives = [];
  for (const pin of [c.policyEntry, c.independentEntry]) {
    const id = checkedAddress(p, pin);
    if (!available(p, id, time(recordedBy))) continue;
    if (!permitted(id)) return gap;
    const { memory, prov } = p.records.get(id).spec;
    const graph = key(memory.inGraph);
    const author = key(prov.wasAttributedTo);
    const act = p.facts.records[key(prov.wasGeneratedBy)];
    const plan = checkedAddress(p, pin === c.policyEntry ? c.original : c.current);
    const links = [...p.records].filter(([, doc]) => doc.kind === 'Statement' &&
      doc.spec.predicate.namespace === 'memory' && key(doc.spec.subject) === id);
    const recalls = links.filter(([, doc]) => doc.spec.predicate.name === 'recalls');
    if (!links.every(([link, doc]) => permitted(link) && key(doc.spec.context) === graph &&
      doc.metadata.annotations['iac.chthonios.org/parent-resource'] === graph)) return gap;
    assert.equal(recalls.length, 1);
    assert.equal(key(recalls[0][1].spec.object), subject);
    assert.deepEqual([memory.sourceContext, memory.sourceIdentity], c.acceptance.identity);
    assert.equal(memory.sourceRevision, c.acceptance.revision);
    assert.equal(key(act.actor), author);
    assert.equal(time(act.occurredAt), time(prov.generatedAtTime));
    assert.equal(graph, key(p.facts.records[id].graph));
    for (const input of [subject, plan]) assert(act.inputs.some(x => key(x.ref) === input));
    const entry = { id, author, formed: prov.generatedAtTime };
    if (pin === c.policyEntry) policyEntries.push(entry);
    else assert(links.some(([, doc]) => doc.spec.predicate.name === 'interpretation' &&
      doc.spec.object.apiVersion === 'context.chthonios.org/v1' && doc.spec.object.kind === 'Statement'));
    perspectives.push(entry);
  }
  const result = { acceptanceIds, eligible, policyEntries, perspectives, commission: null };
  const trigger = checkedAddress(p, c.commission);
  if (!eligible || !permitted(trigger)) return result;
  const commissioned = time(p.records.get(trigger).spec.commitment.decidedAt);
  if (time(p.facts.records[activated].occurredAt) > commissioned) return gap;
  const duty = checkedAddress(p, c.review);
  const rule = one(p, duty, 'arisesUnder');
  const scopeTerms = p.records.get(rule).spec.commitment.applicability;
  const applies = (id, kind, target) => type(p, id, 'decisionType') === kind &&
    one(p, id, 'addresses') === target && p.records.get(id).spec.commitment.authorisedScope === scopeTerms;
  if (!permitted(duty) || one(p, duty, 'triggeredBy') !== trigger || one(p, duty, 'concerns') !== subject ||
    one(p, rule, 'governedBy') !== policy || !applies(trigger, 'commissioning', subject)) return gap;
  const assessment = checkedAddress(p, c.assessment);
  const disposition = checkedAddress(p, c.disposition);
  const required = checkedAddress(p, c.independent ? c.independentEntry : c.policyEntry);
  const satisfied = permitted(assessment) && permitted(disposition) &&
    time(p.facts.records[assessment].evaluatedAt) >= commissioned &&
    one(p, assessment, 'assesses') === duty && outgoing(p, assessment, 'examined').includes(required) &&
    type(p, assessment, 'outcome') === 'satisfied' && applies(disposition, 'disposition', duty) &&
    one(p, disposition, 'reliesOn') === assessment;
  result.commission = { trigger, subject, result: satisfied ? 'satisfied' : 'pending' };
  return result;
}
