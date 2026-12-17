// Private impact query over the protected Billing graph. The historical
// account describes reported conduct. Only approval can permit a new use.
import { isDeepStrictEqual } from 'node:util';
import { evaluate, readProfile } from './graph-profile.js';
import { key } from './memory-profile.js';
import { approval, approvalRequest, samePin } from './lesson-approval.js';
import { audit, ref, reference, same, term } from './lesson-formation.js';

const profile = readProfile('lesson-use');
const role = name => term('lesson', name);
const prov = name => term('prov', name);
const commitment = name => term('commitment', name);
const concept = name => ref('Concept', name, 'commitment');
const conduct = ['encountered', 'investigated', 'applied', 'reliedUpon', 'rejected', 'challenged'].map(role);
const at = Date.parse;
const id = target => target.name.toLowerCase();
const statement = target => same(target, ref('Statement', target?.name));

// A valid pin in one citation is insufficient. Compare the identity at both
// ends with the protected chronology, including the actual time of the act.
function checkLinks(a, graph, source, predicate, targets, when, both = false) {
  const expected = [targets].flat();
  const found = a.asserted(graph, source.endpoint, predicate, expected.map(t => t.endpoint));
  for (const link of found) {
    a.covered(key(reference(link)));
    const bound = (side, target) => {
      const pin = a.pin(link, side);
      if (pin) a.check(samePin(pin, target) && at(pin.recordedAt) <= at(when));
    };
    bound('object', expected.find(t => same(t.endpoint, link.spec.object)));
    if (both) bound('subject', source);
  }
  return found;
}

function account(view, a, finding, report) {
  const { owners: [scope], revision, adoption, performer, receipt, platform, assessor } = view.use;
  const { graph } = scope;
  const { record, author, recordActivity, evidence, fields, reports, disputes } = report;
  const { observedAt, recordedAt, perspective } = fields;
  const doc = a.resolve(record.endpoint);
  a.include(evaluate(profile, record.endpoint, { ...view, owning: scope }).result);
  if (doc) a.check(isDeepStrictEqual(doc.spec.lesson, fields) && doc.spec.prov?.generatedAtTime === recordedAt);
  a.check(fields.reasons && perspective && at(observedAt) <= at(recordedAt) && at(recordedAt) <= at(view.cutoff));
  a.asserted(graph, record.endpoint, role('inGraph'), graph);
  for (const [predicate, expected, both] of [
    [prov('wasAttributedTo'), author], [prov('wasGeneratedBy'), recordActivity],
    [role('performer'), performer], [role('work'), finding.work], [role('concernsActivity'), finding.activity],
    [role('concernsRevision'), revision, true], [role('underAdoption'), adoption, true],
    [role('evidence'), evidence], [role('informed'), finding.record],
    [role('accountsFor'), reports.map(r => r.statement), true],
  ]) checkLinks(a, graph, record, predicate, expected, recordedAt, both);

  if (disputes) {
    a.check(samePin(author, assessor) && finding.accounts.some(other =>
      other !== report && samePin(disputes, other.record) && at(other.fields.recordedAt) <= at(recordedAt)));
    checkLinks(a, graph, record, role('disputesAccount'), disputes, recordedAt);
  }
  for (const { statement: act, predicate } of reports) {
    a.check(conduct.some(p => same(p, predicate)));
    const subject = same(predicate, role('reliedUpon')) ? finding.record : finding.activity;
    const links = checkLinks(a, graph, subject, predicate, revision, recordedAt, true);
    for (const link of links) a.check(same(reference(link), act.endpoint));
    if (same(predicate, role('encountered'))) {
      a.check(receipt.event === 'delivery' && samePin(author, platform) && samePin(evidence, receipt.record) &&
        samePin(receipt.release, view.approval.release.record) && same(receipt.recipient, scope.owner) &&
        receipt.observedAt === observedAt);
      checkLinks(a, graph, receipt.record, prov('wasDerivedFrom'), receipt.release, observedAt, true);
    }
  }
}

function decision(view, a, finding, basis) {
  const { owners: [{ graph }], criterion, policy, rule, actor, assessor } = view.use;
  const { determination, assessedAt, recordedAt, question, reasoning, decision, scope, decidedAt } = finding.review;
  const requirement = a.resolve(criterion.endpoint);
  if (requirement) a.check(isDeepStrictEqual(requirement.spec.commitment, rule));
  checkLinks(a, graph, criterion, commitment('governedBy'), policy, assessedAt);
  a.check(at(assessedAt) <= at(recordedAt) && at(recordedAt) <= at(decidedAt) &&
    at(decidedAt) <= at(view.cutoff));
  const review = a.resolve(determination.endpoint);
  if (review) {
    const fields = review.spec.commitment;
    a.check(fields?.question === question && fields.reasoning === reasoning && fields.assessedAt === assessedAt &&
      same(fields.outcome, concept('satisfied')) && review.spec.prov?.generatedAtTime === assessedAt);
  }
  for (const [name, target] of [['assesses', finding.record], ['examined', basis],
    ['assessor', assessor], ['criterion', criterion]]) {
    checkLinks(a, graph, determination, commitment(name), target, assessedAt);
  }
  const outcome = a.resolve(decision.endpoint);
  if (outcome) {
    const fields = outcome.spec.commitment;
    a.check(same(fields?.decisionType, concept('disposition')) && fields.authorisedScope === scope &&
      fields.decidedAt === decidedAt);
  }
  for (const [name, target] of [['addresses', finding.record], ['actor', actor],
    ['authorityBasis', policy], ['reliesOn', determination]]) {
    checkLinks(a, graph, decision, commitment(name), target, decidedAt, name === 'reliesOn');
  }
}

function examine(view, finding, reliance, incoming) {
  const a = audit(view);
  const { owners: [{ graph }], field, performer, contract } = view.use;
  const { subject, record, activity, accounts, review } = finding;
  const when = review?.assessedAt ?? view.use.cutoff;
  a.check(statement(record.endpoint) && accounts.length > 0);
  const assertions = checkLinks(a, graph, subject, term('eai', 'readsField'), field, when, true);
  for (const link of assertions) a.check(same(reference(link), record.endpoint));
  checkLinks(a, graph, record, prov('wasGeneratedBy'), activity, when, true);
  checkLinks(a, graph, record, prov('wasAttributedTo'), performer, when);

  const claims = [];
  for (const report of accounts) {
    account(view, a, finding, report);
    for (const { statement: act, predicate } of report.reports) {
      const citations = incoming(role('accountsFor'), act.endpoint);
      a.check(citations.every(l => accounts.some(other => same(other.record.endpoint, l.spec.subject) &&
        other.reports.some(r => samePin(r.statement, act)))));
      if (same(predicate, role('reliedUpon'))) {
        claims.push(act);
        a.check(at(report.fields.recordedAt) <= at(when));
      }
    }
  }
  for (const link of reliance) a.check(claims.some(claim => same(claim.endpoint, reference(link))));
  if (claims.length) {
    if (review) decision(view, a, finding, claims[0]);
    else a.check(accounts.some(report => report.fields.perspective === 'proposal'));
  } else {
    // Only a reviewed contract tracing this same reader to this same field
    // establishes independence. An empty reliance search cannot do so.
    a.check(review && contract?.verified === true && samePin(contract.reader, subject) &&
      samePin(contract.field, field) && at(contract.verifiedAt) <= at(when) && accounts.some(report =>
        samePin(report.evidence, contract.record) && at(report.fields.recordedAt) <= at(when) &&
        report.reports.some(r => same(r.predicate, role('investigated')))));
    if (review && contract?.record) {
      const proof = a.resolve(contract.record.endpoint);
      if (proof) a.check(contract.text && proof.spec.dcterms?.title === contract.text);
      checkLinks(a, graph, record, prov('wasDerivedFrom'), contract.record, when, true);
      decision(view, a, finding, contract.record);
    }
  }
  return a.result();
}

export function usesOf(input, revision) {
  const { use, cutoff } = input;
  const hidden = { result: 'indeterminate', dependent: [], independent: [], unresolved: [] };
  const scope = use?.owners[0];
  const grant = use?.grant;
  if (!scope || !grant?.active || !same(grant.actor, use.reader) || !same(grant.graph, scope.graph) ||
    !(at(grant.from) <= at(cutoff) && at(cutoff) < at(grant.until)) || at(cutoff) < at(use.cutoff)) return hidden;
  if (!same(revision, use.revision.endpoint)) return { ...hidden, result: 'violated' };

  const bindings = [...input.bindings].sort((a, b) => at(a.recordedAt) - at(b.recordedAt));
  const view = { ...input, bindings };
  const a = audit(view);
  const stages = [use, view.challenge, view.correction].filter(Boolean);
  if (stages.some(stage => stage.coverage !== 'complete') || at(cutoff) > at(stages.at(-1).cutoff)) {
    a.include('indeterminate');
  }
  const { adoption, policy } = use;
  const app = view.approval.applications.find(app => samePin(app.record, adoption));
  a.check(samePin(view.approval.target, use.revision) && samePin(view.approval.release.adoption, adoption) &&
    samePin(app?.policy, policy) && same(app?.grant?.actor, scope.owner));
  // The original approval must resolve. Current clearance is separate.
  a.include(approval(view, revision, adoption.endpoint, approvalRequest(view, adoption.endpoint)).result);

  const scopeResult = a.result();
  const billing = view.docs.filter(d => statement(reference(d)) && same(d.spec.context, scope.graph));
  const incoming = (predicate, target) => billing.filter(d =>
    same(d.spec.predicate, predicate) && same(d.spec.object, target));
  const reliance = incoming(role('reliedUpon'), revision);
  const dependent = [], independent = [], unresolved = new Set();
  // A declaration cannot stand in for a delivery or a contrary report.
  // Recover accounts from both the revision and the acts they describe.
  const accounts = new Set(incoming(role('concernsRevision'), revision).map(l => key(l.spec.subject)));
  for (const act of billing) {
    if (!same(act.spec.object, revision) || !conduct.some(p => same(p, act.spec.predicate))) continue;
    for (const link of incoming(role('accountsFor'), reference(act))) accounts.add(key(link.spec.subject));
  }
  const unresolvedReport = target => {
    a.include(use.coverage === 'complete' ? 'violated' : 'indeterminate');
    unresolved.add(id(target));
  };
  for (const account of accounts) {
    const records = use.findings.flatMap(f => f.accounts
      .filter(r => key(r.record.endpoint) === account).map(() => f.record.endpoint));
    const targets = predicate => billing.filter(l => same(l.spec.predicate, role(predicate)) &&
      key(l.spec.subject) === account).map(l => l.spec.object);
    const findings = targets('informed').filter(statement);
    if (records.length !== 1) {
      a.include(use.coverage === 'complete' ? 'violated' : 'indeterminate');
      // Keep a report traceable via its activity even if the finding edge
      // and its protected entry are both missing.
      const activities = targets('concernsActivity');
      for (const f of use.findings) {
        if (activities.some(activity => same(activity, f.activity.endpoint))) unresolved.add(id(f.record.endpoint));
      }
    }
    for (const finding of findings) {
      if (records.length !== 1 || !same(records[0], finding)) unresolvedReport(finding);
    }
  }
  for (const { spec: { subject } } of reliance) {
    if (!statement(subject) || !use.findings.some(f => same(f.record.endpoint, subject))) unresolvedReport(subject);
  }
  for (const finding of use.findings) {
    const target = finding.record.endpoint;
    if (use.findings.filter(other => same(other.record.endpoint, target)).length !== 1) {
      a.check(false);
      unresolved.add(id(target));
      continue;
    }
    const reports = reliance.filter(link => same(link.spec.subject, target));
    const checked = examine(view, finding, reports, incoming);
    a.include(checked);
    if (unresolved.has(id(target))) continue;
    if (checked !== 'satisfied' || scopeResult !== 'satisfied') unresolved.add(id(target));
    else (reports.length ? dependent : independent).push(id(target));
  }
  return { result: a.result(), dependent: dependent.sort(), independent: independent.sort(),
    unresolved: [...unresolved].sort() };
}
