import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAllDocuments } from 'yaml';
import { readVocabularies } from '../src/build/vocabularies.js';
import { buildPlan } from '../src/build/plan.js';

const root = fileURLToPath(new URL('../..', import.meta.url));

test('lesson follows claim in vocabulary load order', () => {
  const v = readVocabularies(root);
  assert.equal(v.length, 52);
  assert.equal(v[0], 'rdfs');
  assert.deepEqual(v.slice(-12), ['kit', 'agent', 'memory', 'commitment', 'claim', 'lesson', 'flow', 'flow-bind', 'flow-bind-py',
    'flow-bind-js', 'flow-bind-java', 'flow-bind-rs']);
});

test('the BACM vocabularies load together, with bacm-vdml last, before togaf', () => {
  const v = readVocabularies(root);
  assert.deepEqual(v.slice(v.indexOf('bacm'), v.indexOf('togaf')),
    ['bacm', 'bacm-smm', 'bacm-sgy', 'bacm-cap', 'bacm-prd', 'bacm-prc', 'bacm-cus', 'bacm-org', 'bacm-vdml']);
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
  const built = /^eval\/routes-.*\.yaml$/;
  const names = plan.steps.flatMap((s) => [
    ...(s.files ?? []),
    ...(s.documents ?? []).map((d) => d.file),
  ]).filter((f) => !built.test(f));
  assert.ok(names.length > 100);
  for (const f of names) assert.ok(existsSync(join(root, f)), f);
});

test('a graph view left in the working tree is not planned', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'views-'));
  mkdirSync(join(tmp, 'alpha'));
  writeFileSync(join(tmp, 'alpha/index.md'), '# alpha\n');
  writeFileSync(join(tmp, 'alpha/view.yaml'), 'kind: Statement\n');
  writeFileSync(join(tmp, 'alpha/index.html'), '<html/>');
  const text = JSON.stringify(buildPlan(tmp, ['alpha']));
  assert.match(text, /alpha\/index\.md/);
  assert.doesNotMatch(text, /view\.yaml|index\.html/);
});

test('the pack defines the kit but ships none of its content', () => {
  const documents = step('documents').documents.map((d) => d.file);
  assert.ok(documents.includes('kit/index.md'));
  assert.ok(documents.includes('kit/index.ttl'));
  const files = plan.steps.flatMap((s) => [...(s.files ?? []), ...(s.documents ?? []).map((d) => d.file)]);
  assert.ok(!files.some((f) => f.includes('context-kit') || f.startsWith('kit/examples/')));
});

test('memory ships definitions only', () => {
  const documents = step('documents').documents.filter((d) => d.namespace === 'memory');
  assert.deepEqual(documents.map((d) => d.file), ['memory/index.md', 'memory/index.ttl']);
  assert.ok(step('value-schemas').files.includes('prov/ref-schemas.yaml'));
  assert.ok(step('value-schemas').files.includes('memory/ref-schemas.yaml'));
  assert.ok(plan.steps.indexOf(step('value-schemas')) < plan.steps.indexOf(step('kinds')));
  assert.ok(step('kinds').files.includes('memory/CustomResourceDefinitions.yaml'));
  assert.doesNotMatch(JSON.stringify(plan), /memory\/examples|memory-demo|memory\/index\.html/);
});

for (const [namespace, kinds] of [
  ['commitment', ['Commitment', 'Coverage', 'Decision', 'Determination', 'Effect', 'Obligation', 'Requirement']],
  ['claim', ['Claim', 'Promotion']],
  ['lesson', ['AccountOfUse', 'Adoption', 'Contribution', 'Lesson', 'LessonRevision']],
]) {
  test(`${namespace} ships its kinds and their reference schemas`, () => {
    const apiVersion = `${namespace}.chthonios.org/v1`;
    const prefix = `${namespace}-chthonios-org-v1-`;
    const definitions = `${namespace}/CustomResourceDefinitions.yaml`;
    const references = `${namespace}/ref-schemas.yaml`;
    const readDocuments = (file) =>
      parseAllDocuments(readFileSync(join(root, file), 'utf8')).map((doc) => doc.toJS());

    assert.ok(step('kinds').files.includes(definitions));
    assert.ok(step('value-schemas').files.includes(references));
    const crds = readDocuments(definitions);
    assert.deepEqual(crds.map((crd) => crd.spec.kind).sort(), kinds);
    assert.deepEqual(crds.map((crd) => crd.metadata.name).sort(), kinds.map((kind) => prefix + kind));
    for (const crd of crds) assert.equal(crd.spec.apiVersion, apiVersion);
    assert.deepEqual(readDocuments(references).map((ref) => ref.metadata.name).sort(),
      kinds.flatMap((kind) => [`${prefix}${kind}Ref`, `${prefix}${kind}Refs`]));
  });
}

test('both promotion modes belong to the Claim promotion mode scheme', () => {
  const file = 'claim/instances.yaml';
  const instances = parseAllDocuments(readFileSync(join(root, file), 'utf8')).map((doc) => doc.toJS());
  const skos = instances.filter((d) => d.apiVersion === 'skos.chthonios.org/v1' && d.metadata.namespace === 'claim');
  const scheme = { apiVersion: 'skos.chthonios.org/v1', kind: 'ConceptScheme', namespace: 'claim', name: 'PromotionModeScheme' };
  assert.deepEqual(skos.filter((d) => d.kind === scheme.kind).map((d) => d.metadata.name), [scheme.name]);
  const modes = skos.filter((d) => d.kind === 'Concept');
  assert.deepEqual(modes.map((d) => d.metadata.name).sort(), ['materialised', 'referential']);
  for (const mode of modes) assert.deepEqual(mode.spec.skos.inScheme, scheme);
});

test('commitment ships definitions only', () => {
  const documents = step('documents').documents.filter((d) => d.namespace === 'commitment');
  assert.deepEqual(documents.map((d) => d.file), ['commitment/index.md', 'commitment/index.ttl']);
  assert.ok(plan.steps.indexOf(step('value-schemas')) < plan.steps.indexOf(step('kinds')));
  assert.doesNotMatch(JSON.stringify(plan), /commitment\/examples|commitment-demo/);
});

test('revision terms precede assertions', () => {
  assert.ok(step('status').files.includes('context/revisions.yaml'));
  assert.ok(plan.steps.indexOf(step('status')) < plan.steps.indexOf(step('statements')));
  assert.doesNotMatch(JSON.stringify(plan), /context\/examples/);
});

test('claim ships definitions only', () => {
  const documents = step('documents').documents.filter((d) => d.namespace === 'claim');
  assert.deepEqual(documents.map((d) => d.file), ['claim/index.md', 'claim/index.ttl']);
  assert.ok(plan.steps.indexOf(step('value-schemas')) < plan.steps.indexOf(step('kinds')));
  assert.doesNotMatch(JSON.stringify(plan), /claim\/examples|claim-demo/);
});

test('lesson ships definitions only', () => {
  const documents = step('documents').documents.filter((d) => d.namespace === 'lesson');
  assert.deepEqual(documents.map((d) => d.file), ['lesson/index.md', 'lesson/index.ttl']);
  assert.ok(plan.steps.indexOf(step('value-schemas')) < plan.steps.indexOf(step('kinds')));
  assert.doesNotMatch(JSON.stringify(plan), /lesson\/examples|lesson-demo/);
});

test('the rules are applied after the statements', () => {
  assert.deepEqual(step('rules').files, ['agent/rules.yaml']);
  assert.ok(plan.steps.indexOf(step('statements')) < plan.steps.indexOf(step('rules')));
});

test('each BACM vocabulary uploads its page and its Turtle', () => {
  const files = step('documents').documents.map((d) => d.file);
  for (const v of ['bacm', 'bacm-smm', 'bacm-sgy', 'bacm-cap', 'bacm-prd', 'bacm-prc', 'bacm-cus', 'bacm-org', 'bacm-vdml']) {
    assert.ok(files.includes(`${v}/index.md`), `${v}/index.md`);
    assert.ok(files.includes(`${v}/index.ttl`), `${v}/index.ttl`);
  }
});
