import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readExample, validateMemory, perspectives, key } from './memory-profile.js';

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

// Simulated service records, kept separate from the example being checked.
const facts = {
  owners: new Map([[key(secretariatGraph), secretariat], [key(supervisorGraph), supervisor]]),
  activities: new Map([
    [key(acceptance.original), {
      actor: secretariat, plan: local('Plan', 'mandate-v3'), version: '3', identity: acceptance.sourceIdentity,
    }],
    [key(local('Activity', 'policy-run')), {
      actor: policyService, plan: local('Plan', 'capture-policy-v2'), version: '2',
    }],
  ]),
  entries: new Map([
    [key(entry('policy-entry')), {
      owner: secretariat, author: policyService, pin: acceptance,
      policyRun: local('Activity', 'policy-run'),
    }],
    [key(entry('secretariat-entry')), { owner: secretariat, author: secretariat, pin: acceptance }],
    [key(entry('supervisor-entry')), { owner: supervisor, author: supervisor, pin: acceptance }],
  ]),
  terms: readExample(['memory/instances', 'memory/properties', 'context/status']
    .map(file => new URL(`../../${file}.yaml`, import.meta.url))),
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
