import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readExample, key } from './memory-profile.js';
import { validateCommitments } from './commitment-profile.js';
import { historyAt } from './commitment-history.js';
import { inclusionAt, withInclusion } from './commitment-inclusion.js';

const file = name => new URL('../../commitment/examples/' + name, import.meta.url);
const bytes = readFileSync(file('manifest.json'));
const batch = { kind: 'manifest', manifest: bytes };
const statements = { kind: 'statements' };
const friday = '2027-01-08T12:00:00Z';
const monday = '2027-01-04T09:00:00Z';
const nextYear = '2028-01-01T00:00:00Z';
const facts = JSON.parse(readFileSync(file('custody.json')));
const [a, b] = facts.memberships;
const { duty, undertaking } = a;
const base = readExample([file('custody.yaml')]);
const links = readExample([file('inclusion.yaml')]);
const dedicated = readExample([file('exception.yaml')]);
function load(extra = [], edit = () => {}) {
  const data = structuredClone(facts);
  const docs = structuredClone([...base, ...extra]);
  edit(data, name => docs.find(doc => doc.metadata.name === name));
  return validateCommitments(docs, data);
}
const check = (profile, row = a, by = friday, source = batch) =>
  inclusionAt(profile, row.duty, row.undertaking, by, source);

test('each representation yields the same lifetime', () => {
  const ordinary = load(links);
  const disputed = load([...links, ...dedicated]);
  const direct = check(ordinary, a, friday, statements);
  const batched = check(load());
  const materialised = check(disputed, a, friday, statements);
  assert.deepEqual(direct, batched);
  assert.deepEqual(materialised, direct);
  assert.equal(direct.attachedAt, '2027-01-04T09:00:00Z');
  assert.equal(check(ordinary, a, monday, statements).outcome, 'insufficient');
  assert.equal(check(ordinary, a, monday).outcome, 'included');
  const replay = withInclusion(withInclusion(disputed, materialised), check(disputed));
  const state = historyAt(replay, duty, nextYear, nextYear);
  assert.deepEqual(state.periods, [direct.coverageKey]);
  assert.deepEqual(state.holders.performance, ['archive']);
  assert.equal(state.state, 'open');
  assert.deepEqual(historyAt(withInclusion(ordinary, direct), duty, monday, monday).periods, []);
  assert.deepEqual(historyAt(replay, duty, monday, monday).periods, state.periods);
});

test('last slot and stale lookup', () => {
  const profile = load();
  const winner = check(profile);
  const loser = check(profile, b);
  assert.deepEqual([winner.outcome,loser.outcome], ['included','excluded']);
  const missing = check(load([], data => { data.reservations = []; }), b);
  assert.equal(missing.outcome,'insufficient');
  const full = check(profile, a, nextYear);
  assert.equal(full.outcome,'included');
  assert.equal(full.shortfall,true);
});

function repinned(edit, row = a, by = friday) {
  const manifest = JSON.parse(bytes);
  const profile = load([], data => {
    edit(manifest, data);
    data.manifest.sha256 = createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
  });
  return check(profile, row, by, { kind: 'manifest', manifest: JSON.stringify(manifest) });
}

test('a pinned manifest can still have a stale index or misbound facts', () => {
  const item = JSON.stringify(a.item.identity);
  assert.throws(() => check(load(), a, friday, { kind: 'manifest', manifest: bytes + ' ' }), /unverified/);
  assert.throws(() => repinned(m => { m.byItem[item] = [1]; }), /stale item/);
  assert.equal(repinned(m => { delete m.byItem[item]; }).outcome, 'insufficient');
  for (const edit of [
    row => { row.duty = b.duty; },
    row => { row.undertaking = facts.memberships[2].undertaking; },
    row => { row.qualifiedAt = friday; },
    row => { row.acceptance.revision = '2'; },
    row => { row.reservation.outcome = 'rejected'; },
  ]) assert.throws(() => repinned(m => edit(m.rows[0])), /misbound/);
  assert.throws(() => check(load([], data => { data.reservations[1].outcome = 'won'; })), /conflicting winners/);
  assert.throws(() => load([], data => {
    data.memberships[1].identity = a.identity;
  }), /conflicting membership/);
  const bad = load(links, (_, find) => {
    find('first-inclusion').metadata.annotations['commitment.chthonios.org/membership'] = JSON.stringify(b);
  });
  assert.throws(() => check(bad, a, friday, statements), /misbound/);
});

test('authority, occurrence, conditions and evidence must all be available at the cutoff', () => {
  for (const name of ['submitted', 'folio-a', 'standing-act', 'standing-acceptance',
    'custody-mandate', 'retain', 'custody-policy', 'storage']) {
    const profile = load([], data => {
      const id = Object.keys(data.records).find(address => address.endsWith('/' + name));
      data.records[id].recordedAt = friday;
    });
    assert.equal(check(profile, a, monday).outcome, 'insufficient', name);
    const later = withInclusion(profile, check(profile));
    assert.deepEqual(historyAt(later, duty, monday, monday).periods, [], name);
    assert.equal(historyAt(later, duty, monday, friday).periods.length, 1, name);
  }
  const delayed = load([], data => { data.reservations[0].recordedAt = friday; });
  assert.equal(check(delayed, a, monday).outcome, 'insufficient');
  const altered = check(delayed);
  altered.duty = b.duty;
  assert.throws(() => withInclusion(delayed, altered), /altered/);
  assert.throws(() => withInclusion(load(), check(delayed)), /unverified/);
});

const logical = (profile, name) => [...profile.duties].find(([, doc]) => doc.metadata.name === name)[0];
test('retirement, expired operational permission and closed intake leave earlier custody intact', () => {
  const profile = load(dedicated);
  const { appointment, permission } = profile.facts;
  assert.equal(Date.parse(appointment.until) - Date.parse(appointment.from), 2 * 86400000);
  assert(Date.parse(appointment.until) < Date.parse(friday));
  assert(Date.parse(permission.until) < Date.parse(nextYear));
  const after = withInclusion(profile, check(profile));
  const state = historyAt(after, duty, nextYear, nextYear);
  assert.equal(state.state, 'open');
  assert.deepEqual(state.holders, { performance: [permission.actor.name], accountability: ['commission'] });
  assert.equal(state.effects.length, 1);
  const graph = facts.records[key(a.item.ref)].graph;
  assert.deepEqual(after.records.get(key(graph)).spec.prov.wasAttributedTo, appointment.actor);
  assert.deepEqual(after.records.get(key(a.item.ref)).spec.prov.wasAttributedTo, appointment.actor);
  assert.equal(historyAt(after, logical(after, 'contract-a'), nextYear, nextYear).state, 'open');
  assert.deepEqual(base.filter(doc => ['Activity', 'Decision'].includes(doc.kind)).map(doc => doc.metadata.name),
    ['standing-act', 'standing-acceptance', 'submitted']);
  const late = repinned((manifest, data) => {
    manifest.rows[0].qualifiedAt = data.memberships[0].qualifiedAt = nextYear;
    data.manifest.recordedAt = data.reservations[0].at = data.reservations[0].recordedAt = nextYear;
  }, a, nextYear);
  assert.equal(late.outcome, 'excluded');
  assert.equal(late.attachedAt, null);
});

const overflow = facts.memberships[2];
function both(edit) {
  const profile = load([...links, ...dedicated], edit);
  const denied = withInclusion(profile, check(profile, b));
  return withInclusion(denied, check(denied, overflow, nextYear, statements));
}

test('verified rejection, other coverage and the placement rule determine the exception', () => {
  const profile = both();
  const placement = logical(profile, 'place-b');
  assert.deepEqual(historyAt(profile, b.duty, friday, friday).exceptions, ['unestablished']);
  assert.deepEqual(historyAt(profile, b.duty, friday, nextYear).exceptions, ['gap']);
  assert.equal(historyAt(profile, placement, friday, nextYear).state, 'open');
  assert.equal(historyAt(profile, placement, nextYear, nextYear).state, 'discharged');
  const covered = historyAt(profile, b.duty, nextYear, nextYear);
  assert.equal(covered.state, 'open');
  assert.deepEqual(covered.exceptions, []);
  assert.deepEqual(covered.holders.performance, ['archive']);
  const optional = both((_, find) => { find('retain').spec.commitment.consequenceRule = 'Report the gap.'; });
  assert.equal(historyAt(optional, placement, nextYear, nextYear).state, 'unestablished');
  const absent = load(dedicated);
  assert.equal(historyAt(absent, placement, nextYear, nextYear).state, 'unestablished');
});

test('extension preserves both duty keys but only policy-following coverage continues', () => {
  const profile = both();
  const replay = withInclusion(profile, check(profile));
  const seven = '2034-01-04T09:00:00Z';
  const ten = '2037-01-04T09:00:00Z';
  for (const row of [a,b]) {
    assert.equal(historyAt(replay, row.duty, seven, nextYear).state, 'ended');
    const amended = historyAt(replay, row.duty, seven, seven);
    assert.equal(amended.state, 'open');
    assert.deepEqual(amended.linked, []);
    assert.deepEqual(amended.exceptions, row === a ? ['gap'] : []);
    assert.equal(amended.periods.length, row === a ? 0 : 1);
    assert.equal(historyAt(replay, row.duty, ten, ten).state, 'ended');
  }
  const changed = '2029-01-02T00:00:00Z';
  for (const mode of ['replace','supplement']) {
    const variation = load([], data => Object.assign(data.custody.change,
      { mode, occurrence: ['urn:example:custody', mode] }));
    const result = historyAt(withInclusion(variation, check(variation)), duty, changed, changed);
    assert.equal(result.linked[0].prior, duty);
    assert.notEqual(result.linked[0].duty, duty);
    assert.equal(result.state, mode === 'replace' ? 'ended' : 'open');
  }
});

test('a manifest alone cannot trigger placement before the denial or its record', () => {
  const delayed = both(data => { data.reservations[1].recordedAt = friday; });
  const placement = logical(delayed, 'place-b');
  assert.equal(historyAt(delayed, placement, friday, monday).state, 'unestablished');
  const early = load([...links, ...dedicated], data => {
    data.reservations[1].recordedAt = nextYear;
  });
  const assigned = withInclusion(early, check(early, b, nextYear));
  assert.equal(historyAt(assigned, placement, friday, friday).state, 'unestablished');
  assert.equal(historyAt(assigned, placement, friday, nextYear).state, 'unestablished');
  assert.equal(historyAt(withInclusion(early, check(early)), placement, friday, nextYear).state, 'unestablished');
});

test('materialisation cannot move the original attachment or reveal a later duty record', () => {
  const moved = load(dedicated, (_, find) => {
    find('attach-a').spec.commitment.effectiveFrom = friday;
  });
  assert.throws(() => historyAt(withInclusion(moved, check(moved)), duty, friday, friday), /attachment moved/);
  const delayed = load(dedicated, data => {
    const id = Object.keys(data.records).find(id => id.endsWith('/retained-a'));
    data.records[id].recordedAt = nextYear;
  });
  const replay = withInclusion(delayed, check(delayed));
  assert.deepEqual(historyAt(replay, duty, friday, friday).effects, []);
  assert.equal(historyAt(replay, duty, friday, nextYear).effects.length, 1);
});

test('late evidence of existing coverage establishes no placement gap at rejection', () => {
  const profile = both((data, find) => {
    data.memberships[2].qualifiedAt = data.reservations[2].at = monday;
    find('overflow-inclusion').metadata.annotations['commitment.chthonios.org/membership'] =
      JSON.stringify(data.memberships[2]);
  });
  const placement = logical(profile, 'place-b');
  assert.equal(historyAt(profile, placement, friday, friday).state, 'unestablished');
  assert.deepEqual(historyAt(profile, b.duty, friday, nextYear).holders.performance, ['archive']);
  assert.equal(historyAt(profile, placement, friday, nextYear).state, 'unestablished');
});

test('a repinned manifest can vary name case but never stable identity', () => {
  const result = repinned(m => { m.rows[0].item.ref.name = 'Folio-A'; });
  assert.deepEqual(result, check(load()));
  assert.throws(() => repinned(m => { m.rows[0].item.identity[1] = 'Folio-A'; }), /stale item/);
});

test('qualification on a Statement uses case-insensitive reference addresses', () => {
  const profile = load(links, (data, find) => {
    const annotation = find('first-inclusion').metadata.annotations;
    const field = 'commitment.chthonios.org/membership';
    const row = JSON.parse(annotation[field]);
    row.acceptance.ref.name = 'Standing-Acceptance';
    annotation[field] = JSON.stringify(row);
    data.memberships[0].item.ref.name = 'Folio-A';
  });
  const result = check(profile, a, friday, statements);
  assert.equal(result.outcome, 'included');
  assert.equal(result.pins.item.ref.name, 'Folio-A');
  assert.equal(result.coverageKey, check(load()).coverageKey);
});

test('a later reservation publication cannot move the first available proof', () => {
  const june = '2027-06-30T00:00:00Z';
  const read = prepend => {
    const profile = load([], data => {
      const duplicate = { ...data.reservations[0], recordedAt: friday };
      if (prepend) data.reservations.unshift(duplicate);
      else data.reservations.push(duplicate);
    });
    return historyAt(withInclusion(profile, check(profile, a, june)), duty, monday, monday);
  };
  const originalFirst = read(false);
  assert.deepEqual(originalFirst.holders.performance, ['archive']);
  assert.deepEqual(read(true), originalFirst);
});
