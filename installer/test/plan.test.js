import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readVocabularies } from '../src/build/vocabularies.js';
import { buildPlan } from '../src/build/plan.js';

const root = fileURLToPath(new URL('../..', import.meta.url));

test('readVocabularies returns the 31 vocabularies in order', () => {
  const v = readVocabularies(root);
  assert.equal(v.length, 31);
  assert.equal(v[0], 'rdfs');
  assert.deepEqual(v.slice(-4), ['eai', 'togaf', 'babok', 'pmbok']);
});

test('readVocabularies rejects an unlisted vocabulary', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'vocab-'));
  const text = readFileSync(join(root, 'vocabularies.yaml'), 'utf8').replace(', sdlc', '');
  writeFileSync(join(tmp, 'vocabularies.yaml'), text);
  for (const d of readdirSync(root, { withFileTypes: true })) {
    const crd = join(root, d.name, 'CustomResourceDefinitions.yaml');
    if (d.isDirectory() && existsSync(crd)) {
      mkdirSync(join(tmp, d.name));
      copyFileSync(crd, join(tmp, d.name, 'CustomResourceDefinitions.yaml'));
    }
  }
  assert.throws(() => readVocabularies(tmp), /sdlc/);
});

const plan = buildPlan(root, readVocabularies(root));
const step = (id) => plan.steps.find((s) => s.id === id);

test('the plan starts with the pack\'s own schemas', () => {
  assert.equal(plan.steps[0].id, 'pack-schemas');
  assert.equal(plan.steps[0].type, 'apply');
  assert.deepEqual(plan.steps[0].files, ['default/ResourceSchema/context.yaml']);
  assert.equal(plan.steps[1].id, 'statement-kind');
});

test('the plan never applies the server core', () => {
  const files = plan.steps.flatMap((s) => s.files ?? []);
  assert.ok(files.includes('default/ResourceSchema/context.yaml'));
  for (const f of files) {
    assert.doesNotMatch(f, /default\/(ApiGroup|ResourceLogPolicy)\//);
    assert.doesNotMatch(f, /default\/ResourceSchema\/(?!context\.yaml$)/);
    assert.doesNotMatch(f, /ResourceIndexPolicy\/Event\.yaml/);
  }
});

test('kinds apply 10 at a time', () => {
  assert.equal(step('kinds').batch, 10);
});

test('the eval step is conditional and carries both profiles', () => {
  const s = step('eval');
  assert.equal(s.when, 'eval');
  assert.deepEqual(Object.keys(s.profiles).sort(), ['full', 'standalone']);
});

test('every file the plan names exists', () => {
  const built = /^eval\/routes-.*\.yaml$|\/view\.yaml$|\/index\.html$/;
  const names = plan.steps.flatMap((s) => [
    ...(s.files ?? []),
    ...(s.documents ?? []).map((d) => d.file),
  ]).filter((f) => !built.test(f));
  assert.ok(names.length > 100);
  for (const f of names) assert.ok(existsSync(join(root, f)), f);
});

test('views are planned only for namespaces with a view.yaml', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'views-'));
  for (const ns of ['alpha', 'beta', 'gamma']) mkdirSync(join(tmp, ns));
  writeFileSync(join(tmp, 'alpha/view.yaml'), 'kind: Statement\n');
  writeFileSync(join(tmp, 'alpha/index.html'), '<html/>');
  writeFileSync(join(tmp, 'gamma/view.yaml'), 'kind: Statement\n');
  writeFileSync(join(tmp, 'gamma/index.html'), '<html/>');
  const p = buildPlan(tmp, ['alpha', 'beta', 'gamma']);
  const get = (id) => p.steps.find((s) => s.id === id);
  assert.deepEqual(get('views').files, ['alpha/view.yaml', 'gamma/view.yaml']);
  assert.deepEqual(get('views-html').documents.map((d) => d.file), ['alpha/index.html', 'gamma/index.html']);
});
