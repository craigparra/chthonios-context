// Private, offline decision example. Inputs are independent projections of
// verified records and current grants for this operation, never public claims.
import assert from 'node:assert/strict';
import { instant } from './commitment-profile.js';
import { key } from './memory-profile.js';

const text = value => typeof value === 'string' && value.trim().length > 0;
const time = value => instant(value, 'assurance time');
const satisfied = key({ apiVersion: 'skos.chthonios.org/v1', kind: 'Concept',
  namespace: 'commitment', name: 'satisfied' });

function pin({ endpoint, issuer, identity, revision } = {}) {
  assert([issuer, identity, revision].every(text));
  return JSON.stringify([key(endpoint), issuer, identity, revision]);
}

function basis(records) {
  assert(Array.isArray(records) && records.length > 0);
  const pins = Array.from(records, pin);
  assert.equal(new Set(pins).size, pins.length);
  return pins.sort();
}

function requirement({ subject, rule, evidence, result } = {}) {
  assert(result === 'indeterminate' && [subject, rule, evidence].every(text));
  return JSON.stringify([subject, rule, evidence]);
}

function permitted(report, request, assurances) {
  const { actor, grants, purpose, criterion, target } = request;
  const now = time(request.instant);
  assert(text(purpose) && criterion.endpoint.kind === 'Requirement' &&
    criterion.endpoint.apiVersion === 'commitment.chthonios.org/v1');
  const expected = basis(request.basis);
  function checkScope(record, subject, evidence) {
    assert(record.purpose === purpose && pin(subject) === pin(target) && pin(record.criterion) === pin(criterion));
    assert.deepEqual(basis(evidence), expected);
  }
  function checkGrant(grant, holder) {
    checkScope(grant, grant.target, grant.basis);
    assert(grant.active === true && key(grant.actor) === key(holder));
    assert(time(grant.from) <= now && now < time(grant.until));
  }
  checkGrant(grants.operation, actor);
  assert(Array.isArray(report.issues));
  const direct = report.result === 'satisfied';
  if (direct) {
    if (report.issues.length) return false;
  } else if (report.result !== 'indeterminate' || request.delegate !== true || !report.issues.length) {
    return false;
  }

  // Require the complete batch for this decision. A favourable finding
  // alongside a dispute, stale finding or unknown record cannot suffice.
  assert(Array.isArray(assurances));
  const pending = new Set(Array.from(report.issues, requirement));
  const seen = new Set();
  for (const record of assurances) {
    const { determination, assessor, assessedAt, until, issue, outcome } = record;
    assert(determination.apiVersion === 'commitment.chthonios.org/v1' && determination.kind === 'Determination');
    const id = key(determination);
    assert(!seen.has(id));
    seen.add(id);
    checkScope(record, record.assesses, record.examined);
    checkGrant(grants.reviewer, assessor);
    assert(time(grants.reviewer.from) <= time(assessedAt) && time(assessedAt) <= now && now < time(until));
    assert(key(outcome) === satisfied);
    if (!direct) assert(pending.delete(requirement(issue)));
  }
  return pending.size === 0;
}

export function assessReliance(report, request, assurances) {
  const direct = report.result;
  try {
    return { direct, permitted: permitted(report, request, assurances) };
  } catch (error) {
    if (error.code !== 'ERR_ASSERTION' && !(error instanceof TypeError)) throw error;
    return { direct, permitted: false };
  }
}
