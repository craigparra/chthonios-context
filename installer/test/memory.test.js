import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  readExample, validateMemory, perspectives, key, interpretations, visibleGraph, formationInputs,
  readPreservation, verifyPreservation,
} from './memory-profile.js';

const fixture = name => new URL(`../../memory/examples/${name}.yaml`, import.meta.url);
const local = (kind, name, group = 'prov') => ({
  apiVersion: `${group}.chthonios.org/v1`, namespace: 'memory-demo', kind, name,
});
const entry = name => local('Recollection', name, 'memory');
const acceptance = {
  sourceContext: 'urn:example:orders', original: local('Activity', 'acceptance'),
  sourceIdentity: 'urn:example:acceptance:47', sourceRevision: '1',
};
const secretariat = local('SoftwareAgent', 'secretariat');
const supervisor = local('Person', 'supervisor');
const policyService = local('SoftwareAgent', 'policy-service');
const secretariatGraph = local('Entity', 'g-secretariat');
const supervisorGraph = local('Entity', 'g-supervisor');

const analystEntry = entry('analyst-entry');
const statement = name => local('Statement', name, 'context');
const evidence = name => local('Evidence', name, 'eval');
const ledger = () => readExample([fixture('ledger')]);
const response = () => readExample([fixture('private-response')]);
const correction = () => readExample([fixture('correction')]);

const analyst = local('Person', 'analyst');
const ledgerGraph = local('Entity', 'g-ledger');
const mapping = {
  original: local('Entity', 'ledger-mapping'), sourceContext: 'urn:example:orders',
  sourceIdentity: 'urn:example:mapping:42', sourceRevision: '7',
};
const prediction = statement('deployment-required');
const reviewerEntry = entry('reviewer-entry');
const correctionEntry = entry('correction-entry');
const reviewActivity = local('Activity', 'mapping-review');
const formation = local('Entity', 'formation-v1');

// Simulated service records, kept separate from the example being checked.
const facts = {
  owners: new Map([[key(ledgerGraph), analyst], [key(secretariatGraph), secretariat], [key(supervisorGraph), supervisor]]),
  activities: new Map([
    [key(acceptance.original), {
      actor: secretariat, plan: local('Plan', 'mandate-v3'), version: '3', identity: acceptance.sourceIdentity,
    }],
    [key(local('Activity', 'policy-run')), {
      actor: policyService, plan: local('Plan', 'capture-policy-v2'), version: '2',
    }],
  ]),
  entries: new Map([
    [key(analystEntry), {
      owner: analyst, author: analyst, pin: mapping, activity: reviewActivity, record: formation,
    }],
    [key(entry('follow-up-entry')), { owner: analyst, author: analyst, pin: mapping }],
    [key(reviewerEntry), {
      owner: supervisor, author: supervisor,
      pin: {
        sourceContext: 'urn:example:orders', original: prediction,
        sourceIdentity: 'urn:example:prediction:51', sourceRevision: '1',
      },
    }],
    [key(correctionEntry), {
      owner: analyst, author: analyst,
      pin: {
        sourceContext: 'urn:example:orders', original: local('Entity', 'compatibility-test'),
        sourceIdentity: 'urn:example:test:63', sourceRevision: '1',
      },
    }],
    [key(entry('policy-entry')), {
      owner: secretariat, author: policyService, pin: acceptance,
      policyRun: local('Activity', 'policy-run'),
    }],
    [key(entry('secretariat-entry')), { owner: secretariat, author: secretariat, pin: acceptance }],
    [key(entry('supervisor-entry')), { owner: supervisor, author: supervisor, pin: acceptance }],
  ]),
  terms: readExample([
    'memory/instances', 'memory/properties', 'context/status', 'eval/properties', 'eval/instances', 'dcterms/properties',
  ].map(file => new URL(`../../${file}.yaml`, import.meta.url))),
};

test('one acceptance has three perspectives', () => {
  const graph = validateMemory(readExample([fixture('acceptance')]), facts);
  const policy = graph.entries.get(key(entry('policy-entry')));
  assert.deepEqual(perspectives(graph, acceptance), ['policy-entry', 'secretariat-entry', 'supervisor-entry']);
  assert.equal(policy.interpretations.length, 0);
  assert.deepEqual(policy.types.sort(), ['episodic', 'prospective']);
  assert.deepEqual(graph.entries.get(key(entry('supervisor-entry'))).responses, [entry('secretariat-entry')]);
  const occurrence = graph.resources.get(key(acceptance.original));
  assert.deepEqual(occurrence.spec.prov.wasAssociatedWith, secretariat);
  assert.deepEqual(occurrence.spec.prov.used, local('Plan', 'mandate-v3'));
  assert.equal(graph.resources.get(key(occurrence.spec.prov.used)).spec.owl.versionInfo, '3');
});

test('matching names ignore case but the entire source pin matters', () => {
  const resources = readExample([fixture('acceptance')]);
  resources.find(r => r.metadata.name === 'policy-entry').metadata.name = 'Policy-Entry';
  const graph = validateMemory(resources, facts);
  assert.deepEqual(perspectives(graph, acceptance), ['Policy-Entry', 'secretariat-entry', 'supervisor-entry']);
  for (const change of [
    { original: { ...acceptance.original, namespace: 'another' } },
    { sourceContext: 'urn:example:other' }, { sourceIdentity: 'urn:example:acceptance:58' }, { sourceRevision: '2' },
  ]) assert.deepEqual(perspectives(graph, { ...acceptance, ...change }), []);
});

const base = readExample([fixture('acceptance')]);
const recall = 'policy-recalls-acceptance';
const parent = 'iac.chthonios.org/parent-resource';
for (const [problem, mutate, reason] of [
  ['missing activity provenance', r => { delete r['policy-run'].spec.prov; }, /missing prov/],
  ['missing prov group', r => { delete r['policy-entry'].spec.prov; }, /missing prov/],
  ['missing memory group', r => { delete r['policy-entry'].spec.memory; }, /missing memory/],
  ['wrong parent', r => { r[recall].metadata.annotations[parent] = key(supervisorGraph); }, /parent/],
  ['wrong graph and matching parent', r => {
    r[recall].spec.context = supervisorGraph;
    r[recall].metadata.annotations[parent] = key(supervisorGraph);
  }, /graph/],
  ['two graphs', r => { r['policy-entry'].spec.memory.inGraph = [secretariatGraph, supervisorGraph]; }, /reference/],
  ['wrong owner', r => { r['policy-entry'].spec.memory.inGraph = supervisorGraph; }, /owner/],
  ['wrong author', r => { r['policy-entry'].spec.prov.wasAttributedTo = secretariat; }, /author/],
  ['two authors', r => { r['policy-entry'].spec.prov.wasAttributedTo = [policyService, secretariat]; }, /reference/],
  ['bad time', r => { r['policy-entry'].spec.prov.generatedAtTime = '2026-02-30T00:00:00Z'; }, /generatedAtTime/],
  ['empty types', r => { r['policy-entry'].spec.memory.memoryType = []; }, /memoryType/],
  ['unrelated scheme', r => { r['policy-entry'].spec.memory.memoryType = r[recall + '-status'].spec.object; }, /scheme/],
  ['unqualified reference', r => { delete r[recall].spec.object.apiVersion; }, /reference/],
  ['wrong predicate kind', r => { r[recall].spec.predicate.kind = 'DatatypeProperty'; }, /predicate/],
  ['embedded revision', r => { r[recall].spec.object.revision = '1'; }, /reference/],
  ['unknown resource', r => { r[recall].spec.object.namespace = 'another'; }, /unresolved/],
  ['missing policy activity', r => { delete r['policy-entry'].spec.prov.wasGeneratedBy; }, /activity/],
  ['missing policy plan', r => { delete r['policy-run'].spec.prov.used; }, /plan/],
  ['mandate as policy', r => { r['policy-run'].spec.prov.used = r.acceptance.spec.prov.used; }, /plan/],
  ['unversioned policy', r => { delete r['capture-policy-v2'].spec.owl; }, /version/],
  ['wrong mandate', r => { r.acceptance.spec.prov.used = r['policy-run'].spec.prov.used; }, /plan/],
  ['reused occurrence name', r => { r.acceptance.spec.dcterms.identifier = 'new-id'; }, /identity/],
  ['source identity changed', r => { r['policy-entry'].spec.memory.sourceIdentity = 'new-id'; }, /pin/],
  ['missing source context', r => { delete r['policy-entry'].spec.memory.sourceContext; }, /pin/],
  ['numeric revision', r => { r['policy-entry'].spec.memory.sourceRevision = 1; }, /pin/],
  ['duplicate link data', r => { r['policy-entry'].spec.memory.recalls = r[recall].spec.object; }, /Statement/],
  ['missing source', r => { delete r[recall]; delete r[recall + '-status']; }, /one recalls/],
  ['two sources', r => {
    r['secretariat-recalls-acceptance'].spec.subject = entry('policy-entry');
    r['secretariat-recalls-acceptance'].spec.object = local('Activity', 'policy-run');
  }, /one recalls/],
  ['wrong response target', r => { r['supervisor-responds-to-secretariat'].spec.object = acceptance.original; }, /Recollection/],
  ['incorrect status', r => { r[recall + '-status'].spec.object.name = 'accepted'; }, /candidate/],
  ['missing status', r => { delete r[recall + '-status']; }, /status/],
  ['duplicate identity', r => {
    r.duplicate = structuredClone(r.acceptance);
    r.duplicate.metadata.name = 'ACCEPTANCE';
  }, /duplicate/],
]) {
  test(`rejects ${problem}`, () => {
    const resources = Object.fromEntries(structuredClone(base).map(r => [r.metadata.name, r]));
    mutate(resources);
    assert.throws(() => validateMemory(Object.values(resources), facts), reason);
  });
}

test('only the prediction is disputed', () => {
  const original = validateMemory(ledger(), facts);
  const claims = interpretations(original, analystEntry);
  const claimNames = claims.map(c => c.name).sort();
  assert.deepEqual(claimNames, ['deployment-required', 'indirect-use']);
  assert.deepEqual(claims.map(key).sort(), claimNames.map(name => key(statement(name))));
  assert.deepEqual(original.supports, [{ subject: evidence('mapping-evidence'), object: statement('indirect-use') }]);
  assert.deepEqual(original.refutes, []);

  const later = validateMemory([...base, ...ledger(), ...response(), ...correction()], facts);
  const supported = later.supports.map(link => link.object.name);
  const refuted = later.refutes.map(link => link.object.name);
  assert.deepEqual(supported, ['indirect-use']);
  assert.deepEqual(refuted, ['deployment-required']);
  assert.deepEqual(later.refutes[0].subject, evidence('compatibility-evidence'));
  assert.deepEqual(interpretations(later, analystEntry), claims);
  for (const [id, resource] of original.resources) assert.deepEqual(later.resources.get(id), resource);
});

test('the correction has its own attribution and replaces the prediction', () => {
  const graph = validateMemory([...ledger(), ...correction()], facts);
  assert.deepEqual(interpretations(graph, correctionEntry), [statement('deployment-unnecessary')]);
  assert.deepEqual(graph.entries.get(key(correctionEntry)).author, analyst);
  assert.deepEqual(graph.replacements, [{ subject: prediction, object: statement('deployment-unnecessary') }]);
});

const ledgerReader = {
  read: new Set([ledgerGraph, analyst, mapping.original, reviewActivity, formation, local('Entity', 'release-plan-v2'),
    evidence('mapping-evidence'), evidence('compatibility-evidence'), local('Entity', 'compatibility-test')].map(key)),
};
const reviewer = {
  read: new Set([...ledgerReader.read, key(supervisorGraph), key(supervisor)]),
  write: new Set([key(supervisorGraph)]),
};

function assertResponseVisibility(view, visible) {
  for (const { apiVersion, kind, metadata: { namespace, name } } of response()) {
    assert.equal(view.has(key({ apiVersion, kind, namespace, name })), visible, name);
  }
}

test('a private challenge leaves the complete Ledger graph unchanged', () => {
  const before = validateMemory([...base, ...ledger()], facts);
  const additions = response();
  for (const doc of additions) assert(reviewer.write.has(key(doc.spec.memory?.inGraph ?? doc.spec.context)));
  assert(!reviewer.write.has(key(ledgerGraph)));
  const after = validateMemory([...base, ...ledger(), ...additions], facts);
  const ledgerOnly = visibleGraph(after.resources, ledgerReader);
  assert.deepEqual(ledgerOnly, visibleGraph(before.resources, ledgerReader));
  assert.deepEqual(ledgerOnly, validateMemory(ledger(), facts).resources);
  const review = visibleGraph(after.resources, reviewer);
  assert(review.has(key(prediction)));
  assertResponseVisibility(review, true);
  assert.match(review.get(key(reviewerEntry)).spec.dcterms.description, /alias/);
  assert.deepEqual(review.get(key(statement('reviewer-challenges-prediction'))).spec.object, prediction);
  assert.deepEqual(after.entries.get(key(reviewerEntry)).responses, [analystEntry]);
  assert.deepEqual(after.entries.get(key(reviewerEntry)).challenges, [prediction]);
});

test('a reader missing the target graph sees neither the recalled identity nor the private reason', () => {
  const graph = validateMemory([...base, ...ledger(), ...response()], facts);
  const view = visibleGraph(graph.resources, { read: new Set([supervisor, supervisorGraph].map(key)) });
  const serialized = JSON.stringify([...view]);
  const { memory, dcterms } = graph.resources.get(key(reviewerEntry)).spec;
  assert(!serialized.includes(prediction.name));
  assert(!serialized.includes(memory.sourceIdentity));
  assert(!serialized.includes(dcterms.description));
  assertResponseVisibility(view, false);
});

test('a missing recalls link hides its entry, dependent links and statuses even with a readable target', () => {
  const graph = validateMemory([...base, ...ledger(), ...response()], facts);
  graph.resources.delete(key(statement('reviewer-recalls-prediction')));
  const view = visibleGraph(graph.resources, reviewer);
  assert(view.has(key(prediction)));
  assert(view.has(key(analystEntry)));
  assertResponseVisibility(view, false);
});

test('only the versioned formation record identifies what reached the analyst', () => {
  const graph = validateMemory([...ledger(), ...correction()], facts);
  const entry = graph.entries.get(key(analystEntry));
  const records = JSON.parse(readFileSync(new URL('../../memory/examples/formation.json', import.meta.url)));
  assert.deepEqual(formationInputs(entry, records), {
    offered: [mapping.original, local('Entity', 'release-plan-v2')],
    delivered: [mapping.original],
    cited: [mapping.original],
  });
  assert.equal(formationInputs(entry, []), undefined);
  assert.equal(formationInputs(entry, [{ ...records[0], version: '2' }]), undefined);
  assert.equal(formationInputs(entry, [{ ...records[0], activity: acceptance.original }]), undefined);
});

const challenge = 'reviewer-challenges-prediction';
for (const [problem, mutate, reason] of [
  ['challenge to a recollection', r => { r[challenge].spec.object = analystEntry; }, /Statement/],
  ['challenge to RDF Statement', r => { r[challenge].spec.object.apiVersion = 'rdf.chthonios.org/v1'; }, /Statement/],
  ['challenge to the other claim', r => { r[challenge].spec.object = statement('indirect-use'); }, /challenge/],
  ['challenge to an interpretation link', r => { r[challenge].spec.object = statement('analyst-prediction'); }, /claim/],
  ['response to another entry', r => { r['reviewer-responds-to-analyst'].spec.object = correctionEntry; }, /challenge/],
  ['RDF interpretation', r => { r['analyst-finding'].spec.object.apiVersion = 'rdf.chthonios.org/v1'; }, /Statement/],
  ['claim in another graph', r => {
    for (const name of ['indirect-use', 'indirect-use-status']) {
      r[name].spec.context = supervisorGraph;
      r[name].metadata.annotations[parent] = key(supervisorGraph);
    }
  }, /graph/],
  ['eval on a recollection', r => { r['compatibility-refutes-prediction'].spec.subject = reviewerEntry; }, /Evidence/],
  ['eval targeting a link', r => { r['mapping-supports-finding'].spec.object = statement('analyst-finding'); }, /claim/],
  ['unresolved evidence source', r => { r['mapping-evidence'].spec.dcterms.source.namespace = 'other'; }, /source/],
  ['wrong evidence source', r => { r['compatibility-evidence'].spec.dcterms.source = mapping.original; }, /quote/],
  ['unknown evidence basis', r => { r['mapping-evidence'].spec.eval.basedOn.name = 'unknown'; }, /Basis/],
  ['unqualified evidence basis', r => { delete r['compatibility-evidence'].spec.eval.basedOn.apiVersion; }, /reference/],
  ['non-Basis term as evidence basis', r => {
    r['mapping-evidence'].spec.eval.basedOn = r['mapping-supports-finding'].spec.predicate;
  }, /Basis/],
  ['missing input', r => { delete r['mapping-review'].spec.prov.used; }, /input/],
  ['changed mapping revision', r => { r['ledger-mapping'].spec.owl.versionInfo = '8'; }, /revision/],
  ['unversioned record', r => { delete r['formation-v1'].spec.owl; }, /version/],
]) {
  test(`rejects ${problem}`, () => {
    const docs = [...base, ...ledger(), ...response(), ...correction()];
    const resources = Object.fromEntries(docs.map(r => [r.metadata.name, r]));
    mutate(resources);
    assert.throws(() => validateMemory(docs, facts), reason);
  });
}

test('the same predicate name in another vocabulary is not a memory link', () => {
  const docs = structuredClone(base);
  const link = docs.find(r => r.metadata.name === recall);
  const alias = structuredClone(facts.terms.find(t => t.metadata.name === 'recalls'));
  alias.metadata.namespace = link.spec.predicate.namespace = 'other';
  assert.throws(() => validateMemory(docs, { ...facts, terms: [...facts.terms, alias] }), /predicate/);
});

const retained = local('Entity', 'mapping-v7');
const archiveService = local('SoftwareAgent', 'archive-service');
const archiveReader = { read: new Set([...ledgerReader.read, key(retained), key(archiveService)]) };
const preservation = () => readExample([fixture('preservation')]);
const captures = () => JSON.parse(readFileSync(new URL('../../memory/examples/preservation.json', import.meta.url)));
function readMapping(ref) {
  assert.equal(key(ref), key(retained));
  return readFileSync(new URL('../../memory/examples/mapping-v7.txt', import.meta.url));
}

test('revision seven survives pruning', () => {
  const original = validateMemory([...ledger(), ...preservation()], facts);
  const graph = structuredClone(original);
  const address = key(mapping.original);
  assert.deepEqual(readMapping(retained), Buffer.from(original.resources.get(address).spec.dcterms.description));
  graph.resources.get(address).spec.owl.versionInfo = '8';
  assert.deepEqual(perspectives(graph, mapping), ['analyst-entry', 'follow-up-entry']);
  assert.deepEqual(perspectives(graph, { ...mapping, sourceRevision: '8' }), []);
  assert.equal(readPreservation(graph, archiveReader, captures().full, readMapping).distinctSourceCount, 1);
  assert(graph.resources.delete(address));

  const { recollections, distinctSourceCount } = readPreservation(graph, archiveReader, captures().full, readMapping);
  assert.equal(recollections.length, 2);
  assert.equal(distinctSourceCount, 1);
  for (const { verified } of recollections) assert.equal(verified, 'verified');
});

test('missing history or proof cannot verify even with a current mapping', () => {
  const graph = structuredClone(validateMemory([...ledger(), ...preservation()], facts));
  graph.resources.get(key(mapping.original)).spec.owl.versionInfo = '8';
  assert.equal(verifyPreservation(mapping, retained, readMapping(retained), undefined), 'gap');
  for (const [proof, read] of [[undefined, readMapping], [captures().full, () => undefined]]) {
    const result = readPreservation(graph, archiveReader, proof, read);
    assert.equal(result.distinctSourceCount, 0);
    assert.deepEqual(result.recollections.map(r => r.verified), ['gap', 'gap']);
  }
});

test('access to the graph, original and archive is checked before reading bytes', () => {
  const graph = validateMemory([...ledger(), ...preservation()], facts);
  for (const denied of [ledgerGraph, mapping.original, retained, archiveService]) {
    const grants = structuredClone(archiveReader);
    grants.read.delete(key(denied));
    const result = readPreservation(graph, grants, captures().full, () => assert.fail('unauthorised read'));
    assert.equal(result.distinctSourceCount, 0);
    if (denied === retained) assert.deepEqual(result.recollections.map(r => r.verified), ['gap', 'gap']);
  }
});

test('the retained entity must match the pinned source and the independent capture attribution', () => {
  const docs = [...ledger(), ...preservation()];
  const copy = docs.find(r => r.metadata.name === retained.name);
  const graph = validateMemory(docs, facts);
  const wrongAgent = { ...captures().full, capturedBy: policyService };
  assert.throws(() => readPreservation(graph, archiveReader, wrongAgent, readMapping), /attribution/);
  copy.spec.prov.wasDerivedFrom = formation;
  assert.throws(() => validateMemory(docs, facts), /retained source/);
  copy.spec.owl.versionInfo = '8';
  assert.throws(() => validateMemory(docs, facts), /retained revision/);
});

test('a matching digest cannot establish source or retained identity', () => {
  const { full } = captures();
  const bytes = readMapping(retained);
  for (const change of [
    { sourceContext: 'urn:example:other' }, { original: { ...mapping.original, namespace: 'other' } },
    { sourceIdentity: 'urn:example:mapping:99' }, { sourceRevision: '8' },
  ]) assert.throws(() => verifyPreservation({ ...mapping, ...change }, retained, bytes, full), /source/);
  assert.throws(() => verifyPreservation(mapping, mapping.original, bytes, full), /retained/);
  assert.equal(verifyPreservation(mapping, { ...retained, name: 'Mapping-V7' }, bytes, full), 'verified');
  assert.throws(() => verifyPreservation(mapping, retained, bytes, { ...full, start: 0 }), /boundaries/);
  bytes[0] ^= 1;
  assert.throws(() => verifyPreservation(mapping, retained, bytes, full), /digest/);
});

test('the original cannot serve as its own retained copy even with matching proof and bytes', () => {
  const { full } = captures();
  const bytes = readMapping(retained);
  for (const name of ['ledger-mapping', 'Ledger-Mapping']) {
    const copy = { ...mapping.original, name };
    assert.throws(() => verifyPreservation(mapping, copy, bytes, { ...full, retained: copy }), /distinct/);
  }
});

test('an extract verifies only at the attested byte boundaries', () => {
  const { extract } = captures();
  const pin = { ...mapping, mode: 'extract', start: 27, end: 45 };
  const ref = local('Entity', 'mapping-field-v7');
  const bytes = readMapping(retained).subarray(pin.start, pin.end);
  assert.deepEqual(bytes, Buffer.from('Ledger.externalRef'));
  assert.equal(verifyPreservation(pin, ref, bytes, extract), 'verified');
  assert.throws(() => verifyPreservation(mapping, ref, bytes, extract), /mode/);
  for (const change of [{ start: 28, end: 46 }, { end: 44 }, { end: undefined }]) {
    assert.throws(() => verifyPreservation({ ...pin, ...change }, ref, bytes, extract), /boundaries/);
  }
  for (const change of [{ start: -1, end: 17 }, { start: 27.5, end: 45.5 }]) {
    assert.throws(() => verifyPreservation({ ...pin, ...change }, ref, bytes, { ...extract, ...change }), /boundaries/);
  }
  assert.throws(() => verifyPreservation(pin, ref, bytes.subarray(1), extract), /boundaries/);
  bytes[0] ^= 1;
  assert.throws(() => verifyPreservation(pin, ref, bytes, extract), /digest/);
});
