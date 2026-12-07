import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseAllDocuments } from 'yaml';

// Reads a shell-assignment env file (KEY='value' lines) as deploy/eval/*.env are written.
export function readEnvFile(path) {
  const env = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const m = /^([A-Z_][A-Z0-9_]*)='(.*)'\s*$/.exec(line);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

// Mirrors deploy/eval/render.sh: only the three EVAL_ variables are substituted.
export function renderRoutes(repoRoot, profile) {
  const env = readEnvFile(join(String(repoRoot), 'deploy/eval', `${profile}.env`));
  const tmpl = readFileSync(join(String(repoRoot), 'deploy/eval/routes.yaml.tmpl'), 'utf8');
  return tmpl.replace(/\$\{(EVAL_TOPIC_URI|EVAL_QUEUE_URI|EVAL_URI)\}|\$(EVAL_TOPIC_URI|EVAL_QUEUE_URI|EVAL_URI)(?![A-Z0-9_])/g,
    (_, a, b) => env[a ?? b] ?? '');
}

function resourceEntries(step, text) {
  return parseAllDocuments(text)
    .map((d) => d.toJS())
    .filter((o) => o && o.kind)
    .map((o) => ({
      step,
      apiVersion: o.apiVersion,
      kind: o.kind,
      namespace: o.metadata?.namespace ?? null,
      name: o.metadata.name,
    }));
}

// Every resource and document the plan installs, so uninstall and verify know them.
export function buildManifest(root, plan) {
  const repoRoot = String(root);
  const entries = [];
  for (const step of plan.steps) {
    if (step.type === 'upload') {
      for (const d of step.documents) {
        entries.push({ step: step.id, document: basename(d.file), namespace: d.namespace });
      }
    } else {
      for (const f of step.files) {
        entries.push(...resourceEntries(step.id, readFileSync(join(repoRoot, f), 'utf8')));
      }
      if (step.type === 'routes') {
        entries.push(...resourceEntries(step.id, renderRoutes(repoRoot, 'standalone')));
      }
    }
  }
  return { entries };
}
