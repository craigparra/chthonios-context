// Offline contract for the synthetic examples. Service records and pack terms
// are supplied separately from the graph whose assertions we are checking.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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
  assert(prov, `missing prov group on ${activity.metadata.name}`);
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
  assert(memory, `missing memory group on ${doc.metadata.name}`);
  assert(prov, `missing prov group on ${doc.metadata.name}`);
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
    responses: [], interpretations: [], challenges: [],
    formation: expected.record && checkRecord(doc, resources, expected),
  };
}

function checkParent({ metadata, spec: { context } }) {
  const path = key(context);
  const parent = metadata.annotations?.['iac.chthonios.org/parent-resource'];
  assert(text(parent) && parent.replace(/[^/]+$/, name => name.toLowerCase()) === path,
    `wrong graph parent on ${metadata.name}`);
}

function checkRecord(doc, resources, expected) {
  const activity = doc.spec.prov.wasGeneratedBy;
  const record = doc.spec.dcterms?.references;
  assert(activity && key(activity) === key(expected.activity), 'wrong formation activity');
  assert(record && key(record) === key(expected.record), 'wrong formation record');
  const run = resolve(resources, activity).spec.prov;
  assert(run?.used && key(run.used) === key(expected.pin.original), 'wrong formation input');
  assert.equal(key(run.wasAssociatedWith), key(expected.author), 'wrong activity actor');
  const input = resolve(resources, run.used);
  assert.equal(input.spec.owl?.versionInfo, expected.pin.sourceRevision, 'wrong input revision');
  assert.equal(input.spec.dcterms?.identifier, expected.pin.sourceIdentity, 'wrong input identity');
  const history = resolve(resources, record);
  const version = history.spec.owl?.versionInfo;
  assert(text(version), 'missing record version');
  assert.equal(key(history.spec.prov?.wasGeneratedBy), key(activity), 'wrong recorded activity');
  return { activity, record, version };
}

export function formationInputs(recollection, records) {
  const binding = recollection.formation;
  if (!binding) return undefined;
  const match = records.find(r => key(r.record) === key(binding.record) && r.version === binding.version &&
    key(r.activity) === key(binding.activity));
  if (!match) return undefined;
  const { offered, delivered, cited } = match;
  for (const list of [offered, delivered, cited]) {
    assert(Array.isArray(list), 'invalid input list');
    list.forEach(key);
  }
  return { offered, delivered, cited };
}

export function interpretations(graph, recollectionRef) {
  return resolve(graph.entries, recollectionRef, 'Recollection').interpretations;
}

// A graph grant covers its entries and Statements. Other local resources
// require individual grants. Pack terms are public in this fixture.
export function visibleGraph(resources, grants) {
  const view = new Map();
  const recalls = new Map();
  for (const [id, doc] of resources) {
    const graph = doc.spec.context ?? doc.spec.memory?.inGraph;
    if (!grants.read.has(graph ? key(graph) : id)) continue;
    view.set(id, doc);
    if (doc.kind === 'Statement' && key(doc.spec.predicate) === memory + 'recalls') {
      recalls.set(key(doc.spec.subject), id);
    }
  }
  function readable(value) {
    if (!value || typeof value !== 'object') return true;
    if (value.namespace === 'memory-demo') return view.has(key(value));
    return Object.values(value).every(readable);
  }
  // A Recollection discloses its source pin even without the recalls link.
  // Removing either can hide other links and their statuses in turn.
  let size;
  do {
    size = view.size;
    for (const [id, doc] of view) {
      if ((doc.kind === 'Recollection' && !view.has(recalls.get(id))) || !readable(doc.spec)) view.delete(id);
    }
  } while (size !== view.size);
  return view;
}

const description = 'rdf.chthonios.org/v1/dcterms/Property/description';
const isReplacedBy = 'rdf.chthonios.org/v1/dcterms/Property/isreplacedby';
const status = 'owl.chthonios.org/v1/context/ObjectProperty/status';
const supports = 'owl.chthonios.org/v1/eval/ObjectProperty/supports';
const refutes = 'owl.chthonios.org/v1/eval/ObjectProperty/refutes';
const memory = 'owl.chthonios.org/v1/memory/ObjectProperty/';

function checkClaim(statements, target, graph) {
  const claim = resolve(statements, target, 'context Statement');
  assert.equal(key(claim.spec.predicate), description, 'expected an interpretation claim');
  if (graph) assert.equal(key(claim.spec.context), key(graph), 'wrong claim graph');
}

function checkMemoryLink(graph, { subject, predicate, object, context }) {
  const entry = resolve(graph.entries, subject, 'Recollection');
  assert.equal(key(context), key(entry.graph), 'wrong link graph');
  switch (key(predicate)) {
    case memory + 'recalls':
      resolve(graph.resources, object);
      assert(!entry.pin.original, 'expected one recalls link');
      entry.pin.original = object;
      break;
    case memory + 'preservedas': {
      const copy = resolve(graph.resources, object, 'retained entity');
      assert(!entry.retained && copy.apiVersion === 'prov.chthonios.org/v1' && copy.kind === 'Entity',
        'expected one retained PROV Entity');
      assert.equal(copy.spec.owl?.versionInfo, entry.pin.sourceRevision, 'wrong retained revision');
      const agent = resolve(graph.resources, copy.spec.prov?.wasAttributedTo, 'capture agent');
      assert(agent.apiVersion === 'prov.chthonios.org/v1' && agent.kind === 'SoftwareAgent', 'wrong capture agent');
      entry.retained = object;
      break;
    }
    case memory + 'respondsto':
      resolve(graph.entries, object, 'Recollection');
      assert(key(subject) !== key(object), 'expected a distinct Recollection');
      entry.responses.push(object);
      break;
    case memory + 'interpretation':
      checkClaim(graph.statements, object, context);
      entry.interpretations.push(object);
      break;
    case memory + 'challenges':
      checkClaim(graph.statements, object);
      entry.challenges.push(object);
      break;
    default:
      assert.fail(`unexpected predicate ${key(predicate)}`);
  }
}

function checkLink(graph, spec) {
  const { context, subject, predicate, object } = spec;
  const id = key(predicate);
  switch (id) {
    case description:
      resolve(graph.resources, subject);
      assert(text(object), 'expected claim text');
      break;
    case supports:
    case refutes: {
      const evidence = resolve(graph.resources, subject);
      assert(evidence.apiVersion === 'eval.chthonios.org/v1' && evidence.kind === 'Evidence', 'expected eval Evidence');
      const source = resolve(graph.resources, evidence.spec.dcterms?.source, 'evidence source');
      const quote = evidence.spec.eval?.quote;
      assert(text(quote) && source.spec.dcterms?.description === quote, 'expected verbatim quote from the source');
      checkClaim(graph.statements, object, context);
      graph[id === supports ? 'supports' : 'refutes'].push({ subject, object });
      break;
    }
    case isReplacedBy:
      checkClaim(graph.statements, subject, context);
      checkClaim(graph.statements, object, context);
      assert(key(subject) !== key(object), 'a replacement needs a new name');
      graph.replacements.push({ subject, object });
      break;
    default:
      checkMemoryLink(graph, spec);
  }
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
    } else if (doc.kind === 'Evidence') {
      const basis = resolve(terms, doc.spec.eval?.basedOn, 'Basis');
      assert(basis.apiVersion === 'eval.chthonios.org/v1' && basis.kind === 'Basis' &&
        basis.metadata.namespace === 'eval', 'expected eval Basis');
    }
  }

  const graph = { resources, entries, statements, supports: [], refutes: [], replacements: [] };
  const statuses = new Set();
  const links = new Set();
  const claims = new Set();
  for (const [id, statement] of statements) {
    checkParent(statement);
    const { context, subject, predicate, object } = statement.spec;
    resolve(terms, predicate, 'predicate');
    if (key(predicate) === status) {
      const link = resolve(statements, subject);
      resolve(terms, object);
      assert.equal(key(object), 'skos.chthonios.org/v1/context/Concept/candidate', 'expected candidate status');
      assert.equal(key(context), key(link.spec.context), 'wrong status graph');
      assert(!statuses.has(key(subject)), 'duplicate status');
      statuses.add(key(subject));
    } else {
      links.add(id);
      checkLink(graph, statement.spec);
      if (key(predicate) === description) claims.add(id);
    }
  }
  // Resolve challenges only after collecting every interpretation and response.
  const interpreted = new Set();
  for (const [id, entry] of entries) {
    assert(entry.pin.original, 'expected one recalls link');
    assert(sameSource(entry.pin, facts.entries.get(id).pin), `wrong source pin for ${entry.name}`);
    if (entry.retained) {
      const copy = resolve(resources, entry.retained);
      assert.equal(key(copy.spec.prov.wasDerivedFrom), key(entry.pin.original), 'wrong retained source');
    }
    for (const ref of entry.interpretations) interpreted.add(key(ref));
    for (const target of entry.challenges) {
      assert(key(target) === key(entry.pin.original) &&
        entry.responses.some(ref => interpretations(graph, ref).some(c => key(c) === key(target))),
        'challenge must target the recalled claim from the entry being answered');
    }
  }
  assert.deepEqual(interpreted, claims, 'expected attribution for every claim');
  assert.deepEqual(statuses, links, 'expected exactly one candidate status per relationship or claim');
  return graph;
}

// The request defaults to a full copy. Extract offsets are a separate expectation
// from the trusted capture and never form part of either resource reference.
export function verifyPreservation(pin, retainedRef, bytes, proof) {
  if (!proof || bytes == null) return 'gap';
  assert([proof.sourceContext, proof.sourceIdentity, proof.sourceRevision].every(text) &&
    sameSource(pin, proof), 'wrong preserved source');
  assert.equal(key(retainedRef), key(proof.retained), 'wrong retained reference');
  assert.notEqual(key(retainedRef), key(pin.original), 'retained copy must have a distinct reference');
  key(proof.capturedBy);
  assert.equal(proof.mode, pin.mode ?? 'full', 'wrong capture mode');
  if (proof.mode === 'extract') {
    const { start, end } = proof;
    assert(Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && end > start &&
      start === pin.start && end === pin.end && bytes.length === end - start, 'wrong extract boundaries');
  } else {
    assert.equal(proof.mode, 'full', 'unknown capture mode');
    assert([proof, pin].every(p => !('start' in p || 'end' in p)), 'unexpected full copy boundaries');
  }
  assert.equal(createHash('sha256').update(bytes).digest('hex'), proof.sha256, 'wrong retained digest');
  return 'verified';
}

// Start with validated formation-time links. The current source may have
// disappeared, so check grants on its original address without resolving it.
export function readPreservation(graph, grants, proof, readBytes) {
  const recollections = [];
  const sources = new Set();
  const allowed = ref => grants.read.has(key(ref));
  for (const { name, graph: ownerGraph, pin, retained } of graph.entries.values()) {
    if (!allowed(ownerGraph) || !allowed(pin.original)) continue;
    let verified = 'gap';
    const copy = retained && allowed(retained) && graph.resources.get(key(retained));
    if (copy && proof && allowed(copy.spec.prov.wasAttributedTo)) {
      assert.equal(key(proof.capturedBy), key(copy.spec.prov.wasAttributedTo), 'wrong capture attribution');
      verified = verifyPreservation(pin, retained, readBytes(retained), proof);
    }
    if (verified === 'verified') {
      sources.add(JSON.stringify([pin.sourceContext, key(pin.original), pin.sourceIdentity, pin.sourceRevision]));
    }
    recollections.push({ name, verified });
  }
  return { recollections, distinctSourceCount: sources.size };
}
