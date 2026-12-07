// Runs plan steps against a chthonios client: apply with verification (the algorithm of tools/apply.py),
// document uploads, and the eval Routes. Nothing here prints; progress goes to opts.onProgress.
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

// The documents the server does not have: namespaced ones by listing each (namespace, apiVersion, kind),
// cluster-scoped ones (no namespace) one by one.
async function findMissing(client, docs) {
  const groups = new Map();
  const missing = [];
  for (const d of docs) {
    const ns = d.metadata?.namespace;
    if (!ns) {
      if (!(await client.exists(d.apiVersion, d.kind, null, d.metadata.name))) missing.push(d);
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
    } catch {
      missing.push(...ds); // a kind the server does not know has none of its instances
      continue;
    }
    missing.push(...ds.filter((d) => !have.has(d.metadata.name.toLowerCase())));
  }
  return missing;
}

async function applyBatches(client, docs, batch, report) {
  for (let i = 0; i < docs.length; i += batch) {
    await client.apply(docs.slice(i, i + batch)).catch(() => 0); // a timeout is found by the check that follows
    report(Math.min(i + batch, docs.length), docs.length);
  }
}

// Apply `docs` in batches and check what arrived; re-apply what is missing once. Returns what is still missing.
async function applyVerified(client, docs, batch, step, onProgress) {
  const report = (phase) => (done, total) => onProgress?.({ step, phase, done, total });
  await applyBatches(client, docs, batch, report('apply'));
  let missing = await findMissing(client, docs);
  if (missing.length > 0) {
    await applyBatches(client, missing, batch, report('reapply'));
    missing = await findMissing(client, missing);
  }
  return missing;
}

async function runApply(client, bundleDir, step, opts) {
  const missing = [];
  for (const file of step.files) {
    const gone = await applyVerified(client, readDocs(bundleDir, file), step.batch ?? DEFAULT_BATCH, step.id, opts.onProgress);
    missing.push(...gone.map((d) => entryOf(step.id, d)));
  }
  return missing;
}

async function runUpload(client, bundleDir, step, opts) {
  const missing = [];
  let done = 0;
  for (const doc of step.documents) {
    let code = 0;
    try {
      code = await client.upload(doc.namespace, basename(doc.file), doc.contentType, readFileSync(join(bundleDir, doc.file)));
    } catch { /* an unreadable file or no answer counts as a failed upload */ }
    if (!ok2xx(code)) missing.push({ step: step.id, document: basename(doc.file), namespace: doc.namespace });
    opts.onProgress?.({ step: step.id, phase: 'upload', done: ++done, total: step.documents.length });
  }
  return missing;
}

async function runRoutes(client, bundleDir, step, opts) {
  const missing = [];
  for (const file of step.files ?? []) {
    const gone = await applyVerified(client, readDocs(bundleDir, file), DEFAULT_BATCH, step.id, opts.onProgress);
    missing.push(...gone.map((d) => entryOf(step.id, d)));
  }
  const routes = readDocs(bundleDir, step.profiles[opts.eval]);
  // Routes are never updated: delete each, then create it.
  for (const r of routes) await client.deleteResource(r.apiVersion, r.kind, r.metadata.namespace ?? null, r.metadata.name);
  const gone = await applyVerified(client, routes, DEFAULT_BATCH, step.id, opts.onProgress);
  missing.push(...gone.map((d) => entryOf(step.id, d)));
  return missing;
}

const RUNNERS = { apply: runApply, upload: runUpload, routes: runRoutes };

export async function runStep(client, bundleDir, step, opts) {
  if (opts.eval === 'none' && (step.when === 'eval' || step.type === 'routes')) return { ok: true, missing: [] };
  const missing = await RUNNERS[step.type](client, bundleDir, step, opts);
  return { ok: missing.length === 0, missing };
}

export async function runPlan(client, bundleDir, plan, opts) {
  for (const step of plan.steps) {
    const result = await runStep(client, bundleDir, step, opts);
    if (!result.ok) return { ok: false, failedStep: step.id, missing: result.missing };
  }
  return { ok: true, missing: [] };
}
