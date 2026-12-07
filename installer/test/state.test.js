import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '../src/client.js';
import { readState, writeInstalled, deleteInstalled, compareVersions } from '../src/state.js';
import { startFakeServer } from './fake-server.js';

const canary = { apiVersion: 'iac.chthonios.org/v1', kind: 'CustomResourceDefinition', name: 'rdfs-chthonios-org-v1-Class' };
const manifest = (state) => ({ state, version: '0.1.0', hash: 'abc', eval: 'none', installedAt: '2026-12-07T00:00:00.000Z', entries: [] });

async function setup({ withCanary = false } = {}) {
  const server = await startFakeServer();
  const client = createClient({ base: server.base });
  await client.apply([{ apiVersion: 'iac.chthonios.org/v1', kind: 'Namespace', metadata: { name: 'context' } }]);
  if (withCanary) {
    await client.apply([{
      apiVersion: canary.apiVersion, kind: canary.kind, metadata: { name: canary.name },
      spec: { apiVersion: 'rdfs.chthonios.org/v1', kind: 'Class' },
    }]);
  }
  return { server, client };
}

test('classifies empty', async () => {
  const { server, client } = await setup();
  try {
    assert.deepEqual(await readState(client, canary), { kind: 'empty' });
  } finally { await server.close(); }
});

test('classifies installed', async () => {
  const { server, client } = await setup({ withCanary: true });
  try {
    await writeInstalled(client, manifest('installed'));
    assert.deepEqual(await readState(client, canary), { kind: 'installed', installed: manifest('installed') });
  } finally { await server.close(); }
});

test('classifies foreign', async () => {
  const { server, client } = await setup({ withCanary: true });
  try {
    assert.deepEqual(await readState(client, canary), { kind: 'foreign' });
  } finally { await server.close(); }
});

test('classifies broken', async () => {
  const { server, client } = await setup();
  try {
    await writeInstalled(client, manifest('installed'));
    assert.deepEqual(await readState(client, canary), { kind: 'broken', installed: manifest('installed') });
  } finally { await server.close(); }
});

test('an installing marker classifies as resumable', async () => {
  for (const withCanary of [true, false]) {
    const { server, client } = await setup({ withCanary });
    try {
      await writeInstalled(client, manifest('installing'));
      assert.deepEqual(await readState(client, canary), { kind: 'resumable', installed: manifest('installing') });
    } finally { await server.close(); }
  }
});

test('deleteInstalled removes the manifest and tolerates its absence', async () => {
  const { server, client } = await setup();
  try {
    await writeInstalled(client, manifest('installing'));
    await deleteInstalled(client);
    assert.deepEqual(await readState(client, canary), { kind: 'empty' });
    await deleteInstalled(client);
  } finally { await server.close(); }
});

test('an unreadable manifest is a clear error', async () => {
  const { server, client } = await setup();
  try {
    await client.upload('context', 'installed-manifest.json', 'application/json', 'not json');
    await assert.rejects(readState(client, canary), /installed-manifest\.json.*not valid JSON/);
    await client.upload('context', 'installed-manifest.json', 'application/json', '{"state":"weird"}');
    await assert.rejects(readState(client, canary), /unknown state "weird"/);
  } finally { await server.close(); }
});

test('writeInstalled throws with the status on failure', async () => {
  const server = await startFakeServer({ maxDocumentSize: 5 });
  try {
    await assert.rejects(writeInstalled(createClient({ base: server.base }), manifest('installed')), /413/);
  } finally { await server.close(); }
});

test('compareVersions compares numerically', () => {
  assert.equal(compareVersions('0.10.0', '0.9.3'), 1);
  assert.equal(compareVersions('0.9.3', '0.10.0'), -1);
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
});
