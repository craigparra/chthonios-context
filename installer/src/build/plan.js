import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAllDocuments } from 'yaml';

const DOC_TYPES = { 'index.md': 'text/markdown', 'index.ttl': 'text/turtle' };

function hasDocument(path) {
  const text = readFileSync(path, 'utf8');
  return parseAllDocuments(text).some((d) => d.contents != null);
}

// The ordered load plan. The server's own core (API groups, iac schemas, log
// policies, the Event index policy) is not in it. The pack's own -context value
// schemas, which its kinds reference, come first.
export function buildPlan(repoRoot, vocabs) {
  const root = String(repoRoot);
  const exists = (f) => existsSync(join(root, f));
  const per = (name) => vocabs.map((v) => `${v}/${name}`);
  const apply = (id, files, extra = {}) => ({ id, phase: id, type: 'apply', files, ...extra });

  const documents = ['context', ...vocabs, 'schema'].flatMap((ns) =>
    Object.entries(DOC_TYPES)
      .filter(([f]) => exists(`${ns}/${f}`))
      .map(([f, contentType]) => ({ file: `${ns}/${f}`, namespace: ns, contentType })));
  if (exists('rfc/rfc-bcp14-example.ttl')) {
    documents.push({ file: 'rfc/rfc-bcp14-example.ttl', namespace: 'rfc', contentType: 'text/turtle' });
  }

  const viewNamespaces = ['context', ...vocabs].filter((ns) => exists(`${ns}/view.yaml`));

  const steps = [
    apply('pack-schemas', ['default/ResourceSchema/context.yaml']),
    apply('statement-kind', [
      'default/CustomResourceDefinitions/Statement.yaml',
      'default/ResourceIndexPolicy/context-chthonios-org-v1-Statement.yaml',
      'default/ResourceIndexPolicy/rdf-chthonios-org-v1-Statement.yaml',
    ]),
    apply('namespaces', ['default/Namespace/context.yaml', 'default/Namespace/index.yaml']),
    apply('value-schemas', [
      'rdfs/schemas.yaml',
      ...per('ref-schemas.yaml').filter((f) => exists(f) && hasDocument(join(root, f))),
    ]),
    apply('kinds', per('CustomResourceDefinitions.yaml'), { batch: 10 }),
    apply('typed-resources', vocabs.flatMap((v) =>
      ['instances.yaml', 'classes.yaml', 'properties.yaml'].map((f) => `${v}/${f}`).filter(exists))),
    apply('status', ['context/status.yaml', 'eval/gates.yaml']),
    apply('statements', per('statements.yaml').filter(exists)),
    { id: 'documents', phase: 'documents', type: 'upload', documents },
    {
      id: 'views-html', phase: 'views', type: 'upload',
      documents: viewNamespaces.map((ns) => ({ file: `${ns}/index.html`, namespace: ns, contentType: 'text/html' })),
    },
    apply('views', viewNamespaces.map((ns) => `${ns}/view.yaml`)),
    {
      id: 'eval', phase: 'eval', type: 'routes', when: 'eval',
      files: ['deploy/eval/assessment-index-policy.yaml'],
      profiles: { standalone: 'eval/routes-standalone.yaml', full: 'eval/routes-full.yaml' },
    },
  ];
  return { steps };
}
