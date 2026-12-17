import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAllDocuments } from 'yaml';
import { readVocabularies } from '../src/build/vocabularies.js';
import { buildPlan } from '../src/build/plan.js';
import { buildManifest } from '../src/build/manifest.js';
import { buildBundle } from '../src/build/bundle.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vocabs = readVocabularies(root);
const plan = buildPlan(root, vocabs);
const manifest = buildManifest(root, plan);
const opts = { repoRoot: root, version: '0.1.0', commit: 'abc', serverImage: 'craigparra/chthonios:unstable' };

test('the manifest lists the canary', () => {
  assert.ok(manifest.entries.some((e) => e.apiVersion === 'iac.chthonios.org/v1'
    && e.kind === 'CustomResourceDefinition' && e.namespace === null
    && e.name === 'rdfs-chthonios-org-v1-Class' && e.step === 'kinds'));
});

test('the manifest lists the pack\'s own schemas, cluster-scoped', () => {
  const got = manifest.entries.filter((e) => e.step === 'pack-schemas');
  assert.deepEqual(got.map((e) => e.name), [
    'iac-chthonios-org-v1-dns-label-rfc-1123-context',
    'iac-chthonios-org-v1-Metadata-context',
    'iac-chthonios-org-v1-ResourceReference-context',
  ]);
  for (const e of got) {
    assert.equal(e.apiVersion, 'iac.chthonios.org/v1');
    assert.equal(e.kind, 'ResourceSchema');
    assert.equal(e.namespace, null);
  }
});

test('the manifest counts every Statement', () => {
  let expected = 0;
  for (const v of vocabs) {
    expected += (readFileSync(join(root, v, 'statements.yaml'), 'utf8').match(/^kind: Statement/gm) ?? []).length;
  }
  const got = manifest.entries.filter((e) => e.kind === 'Statement' && e.step === 'statements').length;
  assert.equal(got, expected);
});

test('routes render only the EVAL variables', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'bundle-'));
  try {
    await buildBundle({ ...opts, outDir: tmp });
    const out = readFileSync(join(tmp, 'eval/routes-standalone.yaml'), 'utf8');
    const tmpl = readFileSync(join(root, 'deploy/eval/routes.yaml.tmpl'), 'utf8');
    assert.match(out, /seda:EVAL\.EVIDENCE\.V1/);
    assert.ok(!/\$\{EVAL_/.test(out));
    for (const survivor of ['${body}', '${header[']) {
      if (tmpl.includes(survivor)) assert.ok(out.includes(survivor), survivor);
    }
    assert.match(readFileSync(join(tmp, 'eval/routes-full.yaml'), 'utf8'), /master:eval-evidence:jms:topic/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('the bundle hash is stable', async () => {
  const a = mkdtempSync(join(tmpdir(), 'bundle-a-'));
  const b = mkdtempSync(join(tmpdir(), 'bundle-b-'));
  try {
    const x = await buildBundle({ ...opts, outDir: a });
    const y = await buildBundle({ ...opts, outDir: b });
    assert.equal(x.hash, y.hash);
    assert.match(x.hash, /^[0-9a-f]{64}$/);
    const info = JSON.parse(readFileSync(join(a, 'bundle.json'), 'utf8'));
    assert.equal(info.hash, x.hash);
    assert.equal(info.evalImage, 'chthonios/context-eval:0.1.0');
    assert.equal(info.canary.name, 'rdfs-chthonios-org-v1-Class');
  } finally {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  }
});

test('memory installs one kind, its reference schemas, terms and documents without demo data', () => {
  const names = (step, apiVersion, kind, namespace = null) => manifest.entries
    .filter((e) => e.step === step && e.apiVersion === apiVersion && e.kind === kind && e.namespace === namespace)
    .map((e) => e.name).sort();
  const iac = 'iac.chthonios.org/v1';
  const skos = 'skos.chthonios.org/v1';
  const prefix = 'memory-chthonios-org-v1-';
  assert.ok(names('namespaces', iac, 'Namespace').includes('memory'));
  assert.deepEqual(names('value-schemas', iac, 'ResourceSchema').filter((n) => n.startsWith(prefix)),
    [prefix + 'RecollectionRef', prefix + 'RecollectionRefs']);
  assert.deepEqual(names('kinds', iac, 'CustomResourceDefinition').filter((n) => n.startsWith(prefix)),
    [prefix + 'Recollection']);
  assert.deepEqual(names('typed-resources', skos, 'ConceptScheme', 'memory'), ['MemoryTypeScheme']);
  assert.deepEqual(names('typed-resources', skos, 'Concept', 'memory'),
    ['episodic', 'procedural', 'prospective', 'semantic', 'working']);
  assert.deepEqual(manifest.entries.filter((e) => e.step === 'documents' && e.namespace === 'memory')
    .map((e) => e.document), ['index.md', 'index.ttl']);
  assert.doesNotMatch(JSON.stringify(manifest), /memory-demo/);
});

function assertDefinitions(namespace, kinds, schemes) {
  const iac = 'iac.chthonios.org/v1';
  const skos = 'skos.chthonios.org/v1';
  const names = (step, kind, apiVersion = iac, namespace = null) => manifest.entries
    .filter((e) => e.step === step && e.apiVersion === apiVersion && e.kind === kind && e.namespace === namespace)
    .map((e) => e.name).sort();
  const prefix = `${namespace}-chthonios-org-v1-`;
  assert.ok(names('namespaces', 'Namespace').includes(namespace));
  assert.deepEqual(names('kinds', 'CustomResourceDefinition').filter((n) => n.startsWith(prefix)),
    kinds.map((k) => prefix + k));
  assert.deepEqual(names('value-schemas', 'ResourceSchema').filter((n) => n.startsWith(prefix)),
    kinds.flatMap((k) => [prefix + k + 'Ref', prefix + k + 'Refs']));
  assert.deepEqual(names('typed-resources', 'ConceptScheme', skos, namespace), Object.keys(schemes).sort());
  assert.deepEqual(names('typed-resources', 'Concept', skos, namespace), Object.values(schemes).flat().sort());

  // The manifest lists identities. Check membership in the resources the plan applies.
  const instances = plan.steps.find((step) => step.id === 'typed-resources').files
    .find((file) => file === `${namespace}/instances.yaml`);
  assert.ok(instances);
  const concepts = parseAllDocuments(readFileSync(join(root, instances), 'utf8'))
    .map((doc) => doc.toJS()).filter((item) => item.apiVersion === skos && item.kind === 'Concept');
  for (const [name, members] of Object.entries(schemes)) {
    const group = concepts.filter((item) => item.spec.skos.inScheme.name === name);
    assert.deepEqual(group.map((item) => item.metadata.name).sort(), [...members].sort(), name);
    for (const item of group) {
      assert.deepEqual(item.spec.skos.inScheme, {
        apiVersion: skos, namespace, kind: 'ConceptScheme', name,
      });
    }
  }

  assert.deepEqual(manifest.entries.filter((e) => e.step === 'documents' && e.namespace === namespace)
    .map((e) => e.document), ['index.md', 'index.ttl']);
  assert.ok(!manifest.entries.some((e) => e.apiVersion === `${namespace}.chthonios.org/v1`));
  assert.doesNotMatch(JSON.stringify(manifest), new RegExp(namespace + '-demo'));
}

test('commitment installs seven kinds, their references, schemes, terms and documents only', () => {
  assertDefinitions('commitment',
    ['Commitment', 'Coverage', 'Decision', 'Determination', 'Effect', 'Obligation', 'Requirement'], {
      ResponsibilityScheme: ['accountability', 'performance'],
      PerformanceModeScheme: ['joint', 'independent', 'alternative'],
      OutcomeScheme: ['satisfied', 'unsatisfied', 'included', 'excluded', 'insufficient', 'disputed'],
      DecisionTypeScheme: ['assignment', 'acceptance', 'transfer', 'amendment', 'escalation',
        'disposition', 'adjudication', 'commissioning'],
      EffectTypeScheme: ['arise', 'attach', 'detach', 'amend', 'replace', 'supplement', 'breach',
        'cure', 'discharge', 'reopen', 'invalidate'],
    });
});

test('claim installs two kinds, four references, promotion modes and documents only', () => {
  assertDefinitions('claim', ['Claim', 'Promotion'], { PromotionModeScheme: ['referential', 'materialised'] });
});

test('the manifest owns exactly the six revision terms', () => {
  const names = (kind) => manifest.entries.filter((e) => e.step === 'status' &&
    e.apiVersion === 'owl.chthonios.org/v1' && e.kind === kind && e.namespace === 'context')
    .map((e) => e.name).filter((name) => name !== 'status').sort();
  assert.deepEqual(names('ObjectProperty'), ['objectRevision', 'revisionOf', 'subjectRevision']);
  assert.deepEqual(names('DatatypeProperty'), ['issuingContext', 'resourceIdentity', 'resourceRevision']);
});

test('lesson installs five kinds, ten references, two schemes, twelve concepts and documents only', () => {
  assertDefinitions('lesson', ['AccountOfUse', 'Adoption', 'Contribution', 'Lesson', 'LessonRevision'], {
    LessonTypeScheme: ['technique', 'precaution', 'failure-pattern', 'success-pattern', 'heuristic', 'principle', 'exception'],
    AdoptionLevelScheme: ['informative', 'recommended', 'required-consideration', 'presumptive', 'mandatory'],
  });
});
