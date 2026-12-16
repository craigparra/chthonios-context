// Offline contract for the synthetic examples. Service records and pack terms
// are supplied separately from the graph whose assertions we are checking.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseAllDocuments } from 'yaml';

export function readExample(files) {
  return files.flatMap(file => parseAllDocuments(readFileSync(file, 'utf8')).map(doc => {
    if (doc.errors.length) throw doc.errors[0];
    return doc.toJS();
  }));
}

const text = s => typeof s === 'string' && s.trim().length > 0;
const reference = ({ apiVersion, kind, metadata: { namespace, name } }) => ({ apiVersion, namespace, kind, name });

export function key(ref) {
  const { apiVersion, namespace, kind, name } = ref ?? {};
  assert([apiVersion, namespace, kind, name].every(text) && Object.keys(ref).length === 4 &&
    ![namespace, kind, name].some(s => s.includes('/')), 'expected a qualified reference');
  const path = `${apiVersion}/${namespace}/${kind}/${name.toLowerCase()}`;
  assert(path.length <= 512, 'indexed reference exceeds 512 characters');
  return path;
}

function index(docs) {
  const byKey = new Map();
  for (const doc of docs) {
    const id = key(reference(doc));
    assert(!byKey.has(id), `duplicate resource ${id}`);
    byKey.set(id, doc);
  }
  return byKey;
}

function resolve(index, ref, label = 'resource') {
  const id = key(ref);
  const doc = index.get(id);
  assert(doc, `unresolved ${label} ${id}`);
  return doc;
}

function sameSource(a, b) {
  return key(a.original) === key(b.original) && a.sourceContext === b.sourceContext &&
    a.sourceIdentity === b.sourceIdentity && a.sourceRevision === b.sourceRevision;
}

export function perspectives(graph, sourcePin) {
  return [...graph.entries.values()].filter(e => sameSource(e.pin, sourcePin)).map(e => e.name).sort();
}

function checkFormation(resources, prov, expected) {
  const author = resolve(resources, prov.wasAttributedTo);
  assert(author.apiVersion === 'prov.chthonios.org/v1' &&
    ['Agent', 'Person', 'SoftwareAgent', 'Organization'].includes(author.kind) &&
    key(prov.wasAttributedTo) === key(expected.author), 'wrong entry author');
  const time = prov.generatedAtTime;
  // Example timestamps are UTC, with whole seconds. Round-trip to reject rollover dates.
  assert(text(time) && Number.isFinite(Date.parse(time)) &&
    new Date(time).toISOString().replace('.000Z', 'Z') === time, 'invalid generatedAtTime');

  if (expected.policyRun) {
    assert(prov.wasGeneratedBy && key(prov.wasGeneratedBy) === key(expected.policyRun), 'wrong policy activity');
  }
  if (prov.wasGeneratedBy !== undefined) {
    const run = resolve(resources, prov.wasGeneratedBy);
    assert(run.apiVersion === 'prov.chthonios.org/v1' && run.kind === 'Activity', 'expected PROV activity');
  }
}

function checkActivity(resources, activity, expected) {
  const { prov, dcterms } = activity.spec;
  if (expected.identity) assert.equal(dcterms?.identifier, expected.identity, 'wrong occurrence identity');
  assert.equal(key(prov.wasAssociatedWith), key(expected.actor), 'wrong activity actor');
  resolve(resources, prov.wasAssociatedWith);
  assert(prov.used && key(prov.used) === key(expected.plan), 'wrong activity plan');
  const plan = resolve(resources, prov.used);
  assert(plan.apiVersion === 'prov.chthonios.org/v1' && plan.kind === 'Plan' &&
    plan.spec.owl?.versionInfo === expected.version, 'wrong plan version');
}

function checkEntry(doc, resources, terms, facts) {
  const { memory, prov } = doc.spec;
  const expected = facts.entries.get(key(reference(doc)));
  assert(expected, 'unknown entry provenance');
  const graph = resolve(resources, memory.inGraph);
  const owner = facts.owners.get(key(memory.inGraph));
  assert(graph.apiVersion === 'prov.chthonios.org/v1' && graph.kind === 'Entity' &&
    owner && key(owner) === key(expected.owner), 'wrong graph or owner');
  resolve(resources, owner);
  checkFormation(resources, prov, expected);
  for (const name of ['recalls', 'respondsTo', 'interpretation', 'challenges', 'preservedAs']) {
    assert(!Object.hasOwn(memory, name), `${name} belongs in a Statement`);
  }
  const types = [memory.memoryType].flat();
  assert(types.length, 'empty memoryType');
  const names = types.map(ref => {
    const term = resolve(terms, ref, 'memoryType');
    assert(ref.apiVersion === 'skos.chthonios.org/v1' && ref.kind === 'Concept' &&
      term.spec.skos?.inScheme && key(term.spec.skos.inScheme) === 'skos.chthonios.org/v1/memory/ConceptScheme/memorytypescheme',
      'memoryType outside memory scheme');
    return term.metadata.name;
  });
  const { sourceContext, sourceIdentity, sourceRevision } = memory;
  assert([sourceContext, sourceIdentity, sourceRevision].every(text), 'invalid source pin');
  return {
    name: doc.metadata.name, graph: memory.inGraph, owner, author: prov.wasAttributedTo,
    types: names, pin: { sourceContext, sourceIdentity, sourceRevision },
    responses: [], interpretations: [],
  };
}

function checkParent({ metadata, spec: { context } }) {
  const path = key(context);
  const parent = metadata.annotations?.['iac.chthonios.org/parent-resource'];
  assert(text(parent) && parent.replace(/[^/]+$/, name => name.toLowerCase()) === path,
    `wrong graph parent on ${metadata.name}`);
}

export function validateMemory(docs, facts) {
  const resources = index(docs);
  const terms = index(facts.terms);
  const entries = new Map();
  const statements = new Map();
  for (const [id, doc] of resources) {
    assert.equal(doc.metadata.namespace, 'memory-demo', 'wrong example namespace');
    if (facts.activities.has(id)) checkActivity(resources, doc, facts.activities.get(id));
    if (doc.kind === 'Recollection') {
      assert.equal(doc.apiVersion, 'memory.chthonios.org/v1');
      entries.set(id, checkEntry(doc, resources, terms, facts));
    } else if (doc.kind === 'Statement') {
      assert.equal(doc.apiVersion, 'context.chthonios.org/v1');
      statements.set(id, doc);
    }
  }

  const statuses = new Set();
  const links = new Set();
  for (const [id, statement] of statements) {
    checkParent(statement);
    const { context, subject, predicate, object } = statement.spec;
    const term = resolve(terms, predicate, 'predicate');
    assert(term.apiVersion === 'owl.chthonios.org/v1' && term.kind === 'ObjectProperty', 'expected OWL predicate');
    if (key(predicate) === 'owl.chthonios.org/v1/context/ObjectProperty/status') {
      const link = resolve(statements, subject);
      resolve(terms, object);
      assert.equal(key(object), 'skos.chthonios.org/v1/context/Concept/candidate', 'expected candidate status');
      assert.equal(key(context), key(link.spec.context), 'wrong status graph');
      assert(!statuses.has(key(subject)), 'duplicate status');
      statuses.add(key(subject));
      continue;
    }
    links.add(id);
    const entry = resolve(entries, subject, 'Recollection');
    assert.equal(key(context), key(entry.graph), 'wrong link graph');
    resolve(resources, object);
    switch (term.metadata.name) {
      case 'recalls':
        assert(!entry.pin.original, 'expected one recalls link');
        entry.pin.original = object;
        break;
      case 'respondsTo':
        resolve(entries, object, 'Recollection');
        assert(key(subject) !== key(object), 'expected a distinct Recollection');
        entry.responses.push(object);
        break;
      default:
        assert.fail(`unexpected memory predicate ${term.metadata.name}`);
    }
  }
  for (const [id, entry] of entries) {
    assert(entry.pin.original, 'expected one recalls link');
    assert(sameSource(entry.pin, facts.entries.get(id).pin), `wrong source pin for ${entry.name}`);
  }
  assert.deepEqual(statuses, links, 'expected exactly one candidate status per relationship');
  return { resources, entries, statements };
}
