// A tiny bundle for command tests: the shape of src/build/bundle.js's output (plan.json, manifest.json,
// bundle.json and the files the plan names), with a handful of resources instead of 13,000.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { readExample } from './memory-profile.js';

const IAC = 'iac.chthonios.org/v1';
const CTX = 'context.chthonios.org/v1';
const RDFS = 'rdfs.chthonios.org/v1';
const XSD = 'xsd.chthonios.org/v1';
const OWL = 'owl.chthonios.org/v1';

export const CANARY = { apiVersion: IAC, kind: 'CustomResourceDefinition', name: 'rdfs-chthonios-org-v1-Class' };

const crd = (apiVersion, kind) => ({
  apiVersion: IAC, kind: 'CustomResourceDefinition',
  metadata: { name: `${apiVersion.split('/')[0].replaceAll('.', '-')}-v1-${kind}` },
  spec: { apiVersion, kind },
});
const ns = (name) => ({ apiVersion: IAC, kind: 'Namespace', metadata: { name } });
const res = (apiVersion, kind, namespace, name, spec = {}) => ({ apiVersion, kind, metadata: { name, namespace }, spec });
export const statement = (namespace, name) =>
  res(CTX, 'Statement', namespace, name, { subject: { apiVersion: RDFS, kind: 'Class', namespace: 'rdfs', name: 'Class' } });
const route = (name, uri) => res(IAC, 'Route', 'eval', name, { uri });

// Optional revisions include the real terms and context overview.
export function makeBundle(version, { statements = ['s1', 's2', 's3'], xsd = 0, revisions = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), `bundle-${version}-`));
  const files = {};
  const write = (file, docs) => {
    files[file] = docs;
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), docs.map((d) => stringify(d)).join('---\n'));
  };
  const text = (file, body) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), body);
  };

  write('default/Statement.yaml', [crd(CTX, 'Statement')]);
  write('default/Namespace.yaml', ['context', 'rdfs', 'eval', ...(xsd ? ['xsd'] : [])].map(ns));
  write('rdfs/CustomResourceDefinitions.yaml', [crd(RDFS, 'Class')]);
  if (xsd) write('xsd/CustomResourceDefinitions.yaml', [crd(XSD, 'Datatype')]);
  if (revisions) {
    write('owl/CustomResourceDefinitions.yaml', ['ObjectProperty', 'DatatypeProperty'].map((kind) => crd(OWL, kind)));
    write('context/revisions.yaml', readExample([fileURLToPath(new URL('../../context/revisions.yaml', import.meta.url))]));
  }
  // A pack kind's instance in context too (as status.yaml puts there): uninstall must empty context before CRDs go.
  write('rdfs/classes.yaml', [res(RDFS, 'Class', 'rdfs', 'Resource'), res(RDFS, 'Class', 'rdfs', 'Class'), res(RDFS, 'Class', 'context', 'Status')]);
  if (xsd) write('xsd/instances.yaml', Array.from({ length: xsd }, (_, i) => res(XSD, 'Datatype', 'xsd', `d${i}`)));
  write('rdfs/statements.yaml', statements.map((s) => statement('rdfs', s)));
  write('eval/policy.yaml', [{ apiVersion: IAC, kind: 'ResourceIndexPolicy', metadata: { name: 'eval-chthonios-org-v1-Assessment' }, spec: {} }]);
  const routes = (profile) => [route('evidence-topic', `${profile}:topic`), route('statement-verbs', `${profile}:verbs`)];
  write('eval/routes-standalone.yaml', routes('standalone'));
  write('eval/routes-full.yaml', routes('full'));
  text('context/index.md', revisions
    ? readFileSync(new URL('../../context/index.md', import.meta.url), 'utf8')
    : `# context ${version}\n`);
  text('rdfs/index.md', `# rdfs ${version}\n`);

  const apply = (id, fileList, extra = {}) => ({ id, phase: id, type: 'apply', files: fileList, ...extra });
  const steps = [
    apply('statement-kind', ['default/Statement.yaml']),
    apply('namespaces', ['default/Namespace.yaml']),
    apply('kinds', ['rdfs/CustomResourceDefinitions.yaml', ...(xsd ? ['xsd/CustomResourceDefinitions.yaml'] : []),
      ...(revisions ? ['owl/CustomResourceDefinitions.yaml'] : [])], { batch: 10 }),
    apply('typed-resources', ['rdfs/classes.yaml', ...(xsd ? ['xsd/instances.yaml'] : [])]),
    ...(revisions ? [apply('status', ['context/revisions.yaml'])] : []),
    apply('statements', ['rdfs/statements.yaml']),
    {
      id: 'documents', phase: 'documents', type: 'upload', documents: [
        { file: 'context/index.md', namespace: 'context', contentType: 'text/markdown' },
        { file: 'rdfs/index.md', namespace: 'rdfs', contentType: 'text/markdown' },
      ],
    },
    {
      id: 'eval', phase: 'eval', type: 'routes', when: 'eval', files: ['eval/policy.yaml'],
      profiles: { standalone: 'eval/routes-standalone.yaml', full: 'eval/routes-full.yaml' },
    },
  ];
  const entries = steps.flatMap((step) => {
    if (step.type === 'upload') {
      return step.documents.map((d) => ({ step: step.id, document: d.file.split('/').pop(), namespace: d.namespace }));
    }
    const docs = [...step.files, ...(step.profiles ? [step.profiles.standalone] : [])].flatMap((f) => files[f]);
    return docs.map((d) => ({
      step: step.id, apiVersion: d.apiVersion, kind: d.kind, namespace: d.metadata.namespace ?? null, name: d.metadata.name,
    }));
  });

  const plan = { version, steps };
  const manifest = { entries };
  const bundle = { version, commit: 'test', hash: `hash-${version}`, serverImage: 'craigparra/chthonios:test', canary: CANARY };
  text('plan.json', JSON.stringify(plan));
  text('manifest.json', JSON.stringify(manifest));
  text('bundle.json', JSON.stringify(bundle));
  return { bundleDir: dir, bundle, plan, manifest };
}
