// The commands. Each takes ctx = { client, bundleDir, bundle, plan, manifest, log, onProgress? } and returns
// { ok, code, summary }; none of them exits. Codes: 0 ok; 1 a step, removal or check failed; 2 uninstall without
// --force, or adopt needs --eval; 3 already installed or at this version; 4 a server loaded another way; 5 broken (or interrupted, for
// eval); 6 downgrade; 7 nothing installed.
import { runStep } from './engine.js';
import { readState, writeInstalled, deleteInstalled, compareVersions, FILENAME } from './state.js';
import { counted, countBy, emptyNamespace, findGraphViews, isGraphView, isNamespace, minus, removeEntries, union } from './removal.js';

export { emptyNamespace };

const IAC = 'iac.chthonios.org/v1';
const isInstalledManifest = (i) => i.apiVersion === IAC && i.kind === 'Document' && i.name.toLowerCase() === FILENAME;

const REFUSALS = {
  empty: [7, 'nothing is installed on this server'],
  installed: [3, 'already installed: use upgrade'],
  foreign: [4, "the context pack was loaded another way on this server (its canary is there, the installed manifest isn't); run adopt to record what's there, then upgrade"],
  broken: [5, 'the pack is partly removed from this server (the installed manifest is there, the canary is not): run uninstall --force'],
  resumable: [5, 'an install or upgrade was interrupted: run install to resume it'],
};

const done = (summary) => ({ ok: true, code: 0, summary });
function fail(ctx, code, message, extra = {}) {
  ctx.log(message);
  return { ok: false, code, summary: { message, ...extra } };
}
const refuse = (ctx, state) => fail(ctx, ...REFUSALS[state.kind], { state: state.kind });

// A command whose server calls throw (no answer, an unreadable manifest) fails with code 1 instead of throwing.
const guarded = (fn) => async (ctx, opts = {}) => {
  try {
    return await fn(ctx, opts);
  } catch (e) {
    return fail(ctx, 1, e.message);
  }
};

const record = (ctx, state, evalProfile, entries) => ({
  state, version: ctx.bundle.version, hash: ctx.bundle.hash, eval: evalProfile,
  installedAt: new Date().toISOString(), entries,
});

// What a manifest says may be on the server. An installing marker carries the new run's eval, not the one before
// it, so its eval-step entries may be there either way: all of them count (deleting one that isn't is a 404).
const owned = (m) => (m.state === 'installing' ? m.entries : counted(m.entries, m.eval));

const removalsFrom = (previous, ctx, evalProfile) =>
  minus(owned(previous), counted(ctx.manifest.entries, evalProfile));

// The graph views earlier packs left in this pack's namespaces, listed in a manifest or not.
const graphViews = (ctx) => findGraphViews(ctx.client, ctx.manifest.entries.filter(isNamespace).map((e) => e.name));

// Runs the plan a step at a time, then deletes what `previous` (an installed manifest or an interrupted run's
// marker) had and the bundle doesn't, and any graph view an earlier pack left. The installing marker lists both
// packs' entries, so an interrupted run still knows what to remove; on a fresh install it's written as soon as the
// namespaces (and so `context`) exist.
async function run(ctx, evalProfile, previous) {
  const { client, bundleDir, plan, manifest, log } = ctx;
  const mark = () => writeInstalled(client, record(ctx, 'installing', evalProfile, union(previous?.entries ?? [], manifest.entries)));
  if (previous) await mark();
  for (const step of plan.steps) {
    const result = await runStep(client, bundleDir, step, { eval: evalProfile, onProgress: ctx.onProgress });
    if (!result.ok) {
      return fail(ctx, 1, `step ${step.id} failed: ${result.missing.length} missing`,
        { failedStep: step.id, missing: result.missing, errors: result.errors });
    }
    log(`${step.id}: ok`);
    if (step.id === 'namespaces' && !previous) await mark();
  }
  const removals = union(previous ? removalsFrom(previous, ctx, evalProfile) : [], await graphViews(ctx));
  if (removals.length > 0) {
    const errors = await removeEntries(client, removals, plan.steps);
    if (errors.length > 0) return fail(ctx, 1, `removing ${removals.length} dropped entries failed: ${errors[0].message}`, { errors });
  }
  if (previous || removals.length > 0) log(`removed: ${removals.length}`);
  await writeInstalled(client, record(ctx, 'installed', evalProfile, manifest.entries));
  log(`installed ${ctx.bundle.version} (eval ${evalProfile})`);
  return verify(ctx);
}

export const install = guarded(async (ctx, opts) => {
  const state = await readState(ctx.client, ctx.bundle.canary);
  if (state.kind !== 'empty' && state.kind !== 'resumable') return refuse(ctx, state);
  const previous = state.kind === 'resumable' ? state.installed : null;
  if (previous && compareVersions(previous.version, ctx.bundle.version) > 0) {
    return fail(ctx, 6, `an interrupted install of ${previous.version} is on this server, newer than this installer (${ctx.bundle.version}); resume it with ${previous.version} or newer`);
  }
  return run(ctx, opts.eval ?? previous?.eval ?? 'none', previous);
});

export const upgrade = guarded(async (ctx, opts) => {
  const state = await readState(ctx.client, ctx.bundle.canary);
  if (state.kind === 'resumable') return install(ctx, opts);
  if (state.kind !== 'installed') return refuse(ctx, state);
  const { installed } = state;
  const cmp = compareVersions(installed.version, ctx.bundle.version);
  if (cmp === 0) {
    const rebuilt = installed.hash !== ctx.bundle.hash ? ', from a different build of it: to apply this one, run adopt, then upgrade' : '';
    return fail(ctx, 3, `already at ${installed.version}${rebuilt}`);
  }
  if (cmp > 0) return fail(ctx, 6, `server has a newer pack ${installed.version}; downgrade isn't supported`);
  return run(ctx, opts.eval ?? installed.eval, installed);
});

// Every pack namespace is emptied and deleted, then the cluster-scoped entries (CRDs after their instances are
// gone), then `context` last: it holds the installed manifest, which goes only with the `context` Namespace
// itself, so an interrupted uninstall can be rerun. `context` is emptied (all but the manifest) first, since it
// holds instances of pack kinds too, and a namespace holding an instance whose CRD is gone can't be listed or
// deleted.
export const uninstall = guarded(async (ctx, opts) => {
  const { client, plan, log } = ctx;
  const state = await readState(client, ctx.bundle.canary);
  if (!['installed', 'resumable', 'broken'].includes(state.kind)) return refuse(ctx, state);
  const entries = owned(state.installed);
  if (!opts.force) {
    const counts = countBy(entries);
    for (const [step, kinds] of Object.entries(counts)) {
      log(`${step}: ${Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(', ')}`);
    }
    return fail(ctx, 2, `uninstall would delete ${entries.length} entries and everything in the pack's namespaces: rerun with --force`, { counts });
  }
  const isContext = (e) => isNamespace(e) && e.name.toLowerCase() === 'context';
  const hasContext = entries.some(isContext);
  if (hasContext) await emptyNamespace(client, 'context', isInstalledManifest, { deleteNamespace: false });
  const errors = await removeEntries(client, entries.filter((e) => e.namespace === null && !isContext(e)), plan.steps);
  if (errors.length > 0) return fail(ctx, 1, `uninstall failed: ${errors[0].message}`, { errors });
  if (hasContext) await emptyNamespace(client, 'context', isInstalledManifest);
  else await deleteInstalled(client);
  log(`uninstalled ${state.installed.version}`);
  return done({ removed: entries.length });
});

// Entries against the server: `missing` is what it lacks, `others` what it holds that isn't an entry, among the
// (namespace, kind)s the entries use. Namespaced resources and documents are found by listing each (namespace,
// apiVersion, kind), cluster-scoped resources one by one. A listing that fails counts its whole group as missing,
// unless onListError throws.
async function compareWithServer(client, entries, onListError = () => {}) {
  const groups = new Map();
  const missing = [];
  const others = [];
  for (const e of entries) {
    const [apiVersion, kind, name] = e.document !== undefined ? [IAC, 'Document', e.document] : [e.apiVersion, e.kind, e.name];
    if (e.namespace === null) {
      if (!(await client.exists(apiVersion, kind, null, name))) missing.push(e);
      continue;
    }
    const key = JSON.stringify([e.namespace, apiVersion, kind]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push([e, name]);
  }
  for (const [key, group] of groups) {
    const [ns, apiVersion, kind] = JSON.parse(key);
    let have = new Set();
    try {
      have = await client.listNames(ns, apiVersion, kind);
    } catch (e) {
      onListError(e);
    }
    missing.push(...group.filter(([, name]) => !have.has(name.toLowerCase())).map(([e]) => e));
    const known = new Set(group.map(([, name]) => name.toLowerCase()));
    others.push(...[...have].filter((name) => !known.has(name)).map((name) => ({ apiVersion, kind, namespace: ns, name })));
  }
  return { missing, others: others.filter((i) => !isInstalledManifest(i)) };
}

// An adopted server's version: older than any release, because what's there was matched by name only and may be
// out of date. `upgrade` to any version then applies the whole pack.
export const ADOPTED_VERSION = '0.0.0';

// What adopt would record. Entries are this bundle's that the server has, plus those an earlier manifest listed and
// the server still has, so an upgrade can still remove what the pack dropped. The eval step's entries are always
// listed, as in a bundle's manifest: they only count when eval is wired. Anything else in the pack's namespaces is
// not recorded, only counted in `others`: it may be users' (DISCOVER.md, evidence) and an upgrade must not touch it.
async function surveyForAdopt(ctx, opts) {
  const { client, bundle, manifest } = ctx;
  const state = await readState(client, bundle.canary);
  if (state.kind !== 'foreign' && state.kind !== 'installed') return { refusal: refuse(ctx, state) };
  const previous = state.installed ?? null;
  if (previous && compareVersions(previous.version, bundle.version) > 0) {
    return { refusal: fail(ctx, 6, `server has a newer pack ${previous.version}; adopt it with ${previous.version} or newer`) };
  }
  const all = union(previous?.entries ?? [], manifest.entries);
  const { missing, others } = await compareWithServer(client, all, (e) => {
    if (e.status !== 400 && e.status !== 404) throw e; // 400 is a kind the server doesn't have; anything else is no answer
  });
  const present = minus(all, missing);
  const routes = present.filter((e) => e.step === 'eval' && e.kind === 'Route');
  const evalProfile = opts.eval ?? previous?.eval ?? 'none';
  if (evalProfile === 'none' && routes.length > 0) {
    return { refusal: fail(ctx, 2, `this server has eval Routes (${routes.map((e) => e.name).join(', ')}): say which wiring they are with --eval standalone or --eval full`) };
  }
  const here = new Set(present);
  const entries = all.filter((e) => e.step === 'eval' || here.has(e));
  const othersCount = {};
  for (const { namespace, kind } of others.filter((i) => !isGraphView(i))) {
    othersCount[namespace] ??= {};
    othersCount[namespace][kind] = (othersCount[namespace][kind] ?? 0) + 1;
  }
  const views = others.filter(isGraphView).length;
  const lacking = minus(counted(manifest.entries, evalProfile), present);
  return {
    entries, evalProfile,
    summary: { state: state.kind, eval: evalProfile, found: countBy(counted(present, evalProfile)), missing: countBy(lacking), others: othersCount, graphViews: views },
  };
}

// Records what is on a server the installer has no (or an out-of-date) record of, so that upgrade, verify and
// uninstall manage it. Writes the installed manifest and nothing else.
export const adopt = guarded(async (ctx, opts) => {
  const { refusal, entries, evalProfile, summary } = await surveyForAdopt(ctx, opts);
  if (refusal) return refusal;
  const n = (counts) => Object.values(counts).flatMap((kinds) => Object.values(kinds)).reduce((a, b) => a + b, 0);
  await writeInstalled(ctx.client, { ...record(ctx, 'installed', evalProfile, entries), version: ADOPTED_VERSION, hash: null });
  ctx.log(`adopted: ${n(summary.found)} entries recorded (eval ${evalProfile}), ${n(summary.missing)} of this pack's missing`);
  if (n(summary.others) > 0) {
    ctx.log(`not recorded, and left alone by upgrade: ${Object.entries(summary.others).map(([ns, kinds]) => `${ns} (${Object.entries(kinds).map(([k, c]) => `${c} ${k}`).join(', ')})`).join('; ')}`);
  }
  if (summary.graphViews > 0) ctx.log(`old graph views, which upgrade deletes: ${summary.graphViews} resources`);
  ctx.log(`run upgrade to apply ${ctx.bundle.version}`);
  return done(summary);
});

export const verify = guarded(async (ctx) => {
  const state = await readState(ctx.client, ctx.bundle.canary);
  if (!state.installed) return refuse(ctx, state);
  const entries = counted(state.installed.entries, state.installed.eval);
  const { missing } = await compareWithServer(ctx.client, entries);
  if (missing.length > 0) return fail(ctx, 1, `${missing.length} of ${entries.length} entries missing`, { missing });
  ctx.log(`verified: ${entries.length} entries`);
  return done({ version: state.installed.version, eval: state.installed.eval, checked: entries.length });
});

export const status = guarded(async (ctx) => {
  const { bundle, log } = ctx;
  const state = await readState(ctx.client, bundle.canary);
  const summary = { cli: bundle.version, serverImage: bundle.serverImage, state: state.kind };
  log(`pack ${bundle.version} (tested with ${bundle.serverImage}); server: ${state.kind}`);
  if (state.installed) {
    const { version, eval: evalProfile, entries } = state.installed;
    summary.installed = { version, eval: evalProfile };
    const next = counted(ctx.manifest.entries, evalProfile);
    summary.upgrade = { add: minus(next, counted(entries, evalProfile)).length, remove: removalsFrom(state.installed, ctx, evalProfile).length };
    log(`installed ${version}, eval ${evalProfile}; upgrade adds ${summary.upgrade.add}, removes ${summary.upgrade.remove}`);
  }
  return done(summary);
});

// What install, upgrade, uninstall or adopt would do: entries per step to apply and removals per step and kind, or what
// uninstall deletes, or adopt records. Nothing is changed, and only adopt is refused: for the others the caller
// decides from `state`.
export const plan = guarded(async (ctx, opts) => {
  if (opts.command === 'adopt') {
    const { refusal, summary: survey } = await surveyForAdopt(ctx, opts);
    if (refusal) return refusal;
    ctx.log(JSON.stringify({ command: 'adopt', ...survey }));
    return done({ command: 'adopt', ...survey });
  }
  const state = await readState(ctx.client, ctx.bundle.canary);
  const previous = state.installed ?? null;
  const summary = { command: opts.command, state: state.kind };
  if (opts.command === 'uninstall') {
    summary.counts = previous ? countBy(counted(previous.entries, previous.eval)) : {};
  } else if (opts.command === 'install' || opts.command === 'upgrade') {
    const evalProfile = opts.eval ?? previous?.eval ?? 'none';
    summary.eval = evalProfile;
    summary.steps = {};
    for (const e of counted(ctx.manifest.entries, evalProfile)) summary.steps[e.step] = (summary.steps[e.step] ?? 0) + 1;
    const removals = previous && state.kind !== 'broken' ? removalsFrom(previous, ctx, evalProfile) : [];
    // Only an installed server is sure to have the kinds the check for graph views lists.
    summary.removals = countBy(state.kind === 'installed' ? union(removals, await graphViews(ctx)) : removals);
  } else {
    throw new Error(`plan: unknown command "${opts.command}" (install, upgrade, uninstall or adopt)`);
  }
  ctx.log(JSON.stringify(summary));
  return done(summary);
});

export const setEval = guarded(async (ctx, opts) => {
  const { client, plan: { steps } } = ctx;
  const state = await readState(client, ctx.bundle.canary);
  if (state.kind !== 'installed') return refuse(ctx, state);
  if (opts.eval === 'none') {
    const errors = await removeEntries(client, state.installed.entries.filter((e) => e.step === 'eval'), steps);
    if (errors.length > 0) return fail(ctx, 1, `removing the eval wiring failed: ${errors[0].message}`, { errors });
  } else {
    const result = await runStep(client, ctx.bundleDir, steps.find((s) => s.id === 'eval'), { eval: opts.eval, onProgress: ctx.onProgress });
    if (!result.ok) return fail(ctx, 1, `eval ${opts.eval} failed`, { failedStep: 'eval', missing: result.missing, errors: result.errors });
  }
  await writeInstalled(client, { ...state.installed, eval: opts.eval });
  ctx.log(`eval: ${opts.eval}`);
  return done({ eval: opts.eval });
});
