// Runs plan steps against a chthonios client: apply with verification (the algorithm of tools/apply.py),
// document uploads, and the eval Routes. Nothing here prints; progress goes to opts.onProgress.
//
// A step's result is { ok, missing: Entry[], errors: [{ step, file | document, status?, message }] }. `errors`
// keeps why something is missing: the last failure seen for a file (an apply status or error, a listing failure),
// or the failure of an upload or Route delete.
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseAllDocuments } from 'yaml';

const DEFAULT_BATCH = 150;
const ok2xx = (code) => code >= 200 && code < 300;

const readDocs = (bundleDir, file) =>
  parseAllDocuments(readFileSync(join(bundleDir, file), 'utf8')).map((d) => d.toJS()).filter(Boolean);

const entryOf = (stepId, d) => ({
  step: stepId, apiVersion: d.apiVersion, kind: d.kind,
  namespace: d.metadata?.namespace ?? null, name: d.metadata.name,
});

const fromThrown = (e) => ({ message: e.message, ...(e.status ? { status: e.status } : {}) });
const fromStatus = (code, what = 'HTTP') => ({ status: code, message: `${what} ${code}` });

// The documents the server does not have: namespaced ones by listing each (namespace, apiVersion, kind),
// cluster-scoped ones (no namespace) one by one. A check that fails leaves its documents missing and is passed
// to onError, so the cause is not lost.
async function findMissing(client, docs, onError) {
  const groups = new Map();
  const missing = [];
  for (const d of docs) {
    const ns = d.metadata?.namespace;
    if (!ns) {
      try {
        if (!(await client.exists(d.apiVersion, d.kind, null, d.metadata.name))) missing.push(d);
      } catch (e) {
        onError(fromThrown(e));
        missing.push(d);
      }
      continue;
    }
    const key = JSON.stringify([ns, d.apiVersion, d.kind]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(d);
  }
  for (const [key, ds] of groups) {
    const [ns, apiVersion, kind] = JSON.parse(key);
    let have;
    try {
      have = await client.listNames(ns, apiVersion, kind);
    } catch (e) {
      onError(fromThrown(e));
      missing.push(...ds);
      continue;
    }
    missing.push(...ds.filter((d) => !have.has(d.metadata.name.toLowerCase())));
  }
  return missing;
}

async function applyBatches(client, docs, batch, report, onError) {
  for (let i = 0; i < docs.length; i += batch) {
    try {
      const code = await client.apply(docs.slice(i, i + batch));
      if (!ok2xx(code)) onError(fromStatus(code));
    } catch (e) {
      onError(fromThrown(e)); // the check that follows finds what did not land
    }
    report(Math.min(i + batch, docs.length), docs.length);
  }
}

// Apply `docs` in batches and check what arrived; re-apply what is missing once. Returns what is still missing
// and, when something is, the last failure seen.
async function applyVerified(client, docs, batch, step, onProgress) {
  const report = (phase) => (done, total) => onProgress?.({ step, phase, done, total });
  let last = null;
  const onError = (e) => { last = e; };
  await applyBatches(client, docs, batch, report('apply'), onError);
  let missing = await findMissing(client, docs, onError);
  if (missing.length > 0) {
    await applyBatches(client, missing, batch, report('reapply'), onError);
    missing = await findMissing(client, missing, onError);
  }
  return { missing, error: missing.length > 0 ? last : null };
}

function collect(out, stepId, where, { missing, error }) {
  out.missing.push(...missing.map((d) => entryOf(stepId, d)));
  if (error) out.errors.push({ step: stepId, ...where, ...error });
}

async function runApply(client, bundleDir, step, opts) {
  const out = { missing: [], errors: [] };
  for (const file of step.files) {
    const result = await applyVerified(client, readDocs(bundleDir, file), step.batch ?? DEFAULT_BATCH, step.id, opts.onProgress);
    collect(out, step.id, { file }, result);
  }
  return out;
}

async function runUpload(client, bundleDir, step, opts) {
  const out = { missing: [], errors: [] };
  let done = 0;
  for (const doc of step.documents) {
    let failure = null;
    try {
      const code = await client.upload(doc.namespace, basename(doc.file), doc.contentType, readFileSync(join(bundleDir, doc.file)));
      if (!ok2xx(code)) failure = fromStatus(code);
    } catch (e) {
      failure = fromThrown(e); // an unreadable file or no answer
    }
    if (failure) {
      out.missing.push({ step: step.id, document: basename(doc.file), namespace: doc.namespace });
      out.errors.push({ step: step.id, document: basename(doc.file), ...failure });
    }
    opts.onProgress?.({ step: step.id, phase: 'upload', done: ++done, total: step.documents.length });
  }
  return out;
}

async function runRoutes(client, bundleDir, step, opts) {
  const out = { missing: [], errors: [] };
  for (const file of step.files ?? []) {
    collect(out, step.id, { file }, await applyVerified(client, readDocs(bundleDir, file), DEFAULT_BATCH, step.id, opts.onProgress));
  }
  const file = step.profiles[opts.eval];
  // Routes are never updated: delete each (404 is fine), then create it. A Route whose delete failed may still
  // exist, so it is reported and not applied.
  const fresh = [];
  for (const r of readDocs(bundleDir, file)) {
    let failure = null;
    try {
      const code = await client.deleteResource(r.apiVersion, r.kind, r.metadata.namespace ?? null, r.metadata.name);
      if (!ok2xx(code) && code !== 404) failure = fromStatus(code, 'delete answered HTTP');
    } catch (e) {
      failure = fromThrown(e);
    }
    if (failure) {
      out.missing.push(entryOf(step.id, r));
      out.errors.push({ step: step.id, file, ...failure });
    } else {
      fresh.push(r);
    }
  }
  collect(out, step.id, { file }, await applyVerified(client, fresh, DEFAULT_BATCH, step.id, opts.onProgress));
  return out;
}

const RUNNERS = { apply: runApply, upload: runUpload, routes: runRoutes };

export async function runStep(client, bundleDir, step, opts) {
  if (opts.eval === 'none' && (step.when === 'eval' || step.type === 'routes')) return { ok: true, missing: [], errors: [] };
  const { missing, errors } = await RUNNERS[step.type](client, bundleDir, step, opts);
  return { ok: missing.length === 0, missing, errors };
}

export async function runPlan(client, bundleDir, plan, opts) {
  for (const step of plan.steps) {
    const result = await runStep(client, bundleDir, step, opts);
    if (!result.ok) return { ok: false, failedStep: step.id, missing: result.missing, errors: result.errors };
  }
  return { ok: true, missing: [], errors: [] };
}
