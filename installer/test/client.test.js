import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createClient } from '../src/client.js';
import { startFakeServer } from './fake-server.js';

const V = 'rdf.chthonios.org/v1';
const crd = { apiVersion: 'iac.chthonios.org/v1', kind: 'CustomResourceDefinition', metadata: { name: 'rdf-chthonios-org-v1-Property' }, spec: { apiVersion: V, kind: 'Property' } };

test('client normalises the base URL', async () => {
  const fake = await startFakeServer();
  try {
    for (const base of [`${fake.base}/`, fake.base, `${fake.base}//`]) {
      await createClient({ base }).exists('iac.chthonios.org/v1', 'ApiGroup', null, 'iac.chthonios.org');
    }
    const urls = fake.state.requests.map((r) => r.url);
    assert.equal(urls.length, 3);
    assert.equal(new Set(urls).size, 1);
    assert.match(urls[0], /^\/iac\/namespaces\/default\/ApiGroup\/iac\.chthonios\.org\?apiVersion=/);
  } finally {
    await fake.close();
  }
});

test('apply returns 504 without throwing, and a missing CRD is a 400', async () => {
  const fake = await startFakeServer();
  try {
    const client = createClient({ base: fake.base });
    const stmt = { apiVersion: V, kind: 'Property', metadata: { name: 'p', namespace: 'x' } };
    assert.equal(await client.apply([crd, stmt]), 400);
    assert.equal(await client.apply([crd]), 200);
    fake.failNext(1, 504, { land: false });
    assert.equal(await client.apply([stmt]), 504);
    assert.equal((await client.listNames('x', V, 'Property')).size, 0);
    fake.failNext(1, 504);
    assert.equal(await client.apply([stmt]), 504);
    assert.deepEqual([...await client.listNames('x', V, 'Property')], ['p']);
  } finally {
    await fake.close();
  }
});

test('listNames pages past 1,000', async () => {
  const fake = await startFakeServer();
  try {
    const client = createClient({ base: fake.base });
    const crdS = { ...crd, spec: { apiVersion: 'context.chthonios.org/v1', kind: 'Statement' } };
    crdS.metadata = { name: 'context-chthonios-org-v1-Statement' };
    await client.apply([crdS]);
    const docs = Array.from({ length: 2500 }, (_, i) => ({
      apiVersion: 'context.chthonios.org/v1', kind: 'Statement', metadata: { name: `S-${i}`, namespace: 'n' },
    }));
    assert.equal(await client.apply(docs), 200);
    const names = await client.listNames('n', 'context.chthonios.org/v1', 'Statement');
    assert.equal(names.size, 2500);
    assert.ok(names.has('s-2499'));
  } finally {
    await fake.close();
  }
});

test('documents, namespaces and collections round-trip', async () => {
  const fake = await startFakeServer();
  try {
    const client = createClient({ base: fake.base });
    await client.apply([{ apiVersion: 'iac.chthonios.org/v1', kind: 'Namespace', metadata: { name: 'ns1' } }]);
    assert.equal(await client.exists('iac.chthonios.org/v1', 'Namespace', null, 'NS1'), true);
    assert.equal(await client.upload('ns1', 'a.md', 'text/markdown', '# hi'), 200);
    assert.equal(await client.getDocument('ns1', 'a.md'), '# hi');
    assert.equal(await client.getDocument('ns1', 'nope.md'), null);
    assert.deepEqual(await client.listNamespace('ns1', 10), [{ apiVersion: 'iac.chthonios.org/v1', kind: 'Document', name: 'a.md' }]);
    assert.equal(await client.deleteDocument('ns1', 'a.md'), 200);
    assert.equal(await client.getDocument('ns1', 'a.md'), null);
    assert.equal(await client.deleteCollection('ns1', 'iac.chthonios.org/v1', 'Document', 10), 200);
    assert.equal(await client.deleteNamespace('ns1'), 200);
    assert.equal(await client.exists('iac.chthonios.org/v1', 'Namespace', null, 'ns1'), false);
    assert.deepEqual(await client.listNamespace('ns1', 10), []);
    assert.equal(await client.deleteNamespace('ns1'), 404);
    assert.equal(await client.deleteResource('iac.chthonios.org/v1', 'Namespace', null, 'ns1'), 404);
  } finally {
    await fake.close();
  }
});

test('probe passes on a fresh server and leaves no scratch document', async () => {
  const fake = await startFakeServer();
  try {
    const result = await createClient({ base: fake.base }).probe({ write: true });
    assert.equal(result.ok, true);
    assert.equal(fake.state.documents.size, 0);
  } finally {
    await fake.close();
  }
});

test('a read-only probe checks the server is chthonios and uploads nothing', async () => {
  const fake = await startFakeServer({ maxDocumentSize: 50000 });
  try {
    const result = await createClient({ base: fake.base }).probe();
    assert.equal(result.ok, true);
    assert.deepEqual(fake.state.requests.filter((r) => r.method !== 'GET'), []);
  } finally {
    await fake.close();
  }
});

test('probe rejects a non-chthonios server', async () => {
  const server = http.createServer((req, res) => res.end('hello'));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const result = await createClient({ base: `http://127.0.0.1:${server.address().port}/iac` }).probe();
    assert.equal(result.ok, false);
    assert.match(result.reason, /not a chthonios server/);
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
});

test('probe reports an unreachable server', async () => {
  const result = await createClient({ base: 'http://127.0.0.1:1/iac', timeoutMs: 2000 }).probe();
  assert.equal(result.ok, false);
  assert.match(result.reason, /127\.0\.0\.1:1/);
});

test('probe reports the document size limit and how large it needs', async () => {
  const fake = await startFakeServer({ maxDocumentSize: 50000 });
  try {
    const result = await createClient({ base: fake.base }).probe({ write: true, size: 2500000 });
    assert.equal(result.ok, false);
    assert.match(result.reason, /chthonios\.service\.iac\.document\.stores\.default\.max\.size/);
    assert.match(result.reason, /2,500,000/);
  } finally {
    await fake.close();
  }
});

test('listNames on an unknown kind throws with status 400', async () => {
  const fake = await startFakeServer();
  try {
    const client = createClient({ base: fake.base });
    await assert.rejects(client.listNames('x', V, 'Property'), (e) => e.status === 400);
    await client.apply([crd]);
    assert.equal((await client.listNames('x', V, 'Property')).size, 0);
    await client.deleteResource('iac.chthonios.org/v1', 'CustomResourceDefinition', null, crd.metadata.name);
    await assert.rejects(client.listNames('x', V, 'Property'), (e) => e.status === 400);
  } finally {
    await fake.close();
  }
});

test('exists on an unknown kind is false', async () => {
  const fake = await startFakeServer();
  try {
    assert.equal(await createClient({ base: fake.base }).exists(V, 'Property', 'x', 'p'), false);
  } finally {
    await fake.close();
  }
});

test('a request without apiVersion is rejected by the fake', async () => {
  const fake = await startFakeServer();
  try {
    for (const [method, path] of [['GET', 'Namespace'], ['GET', 'Namespace/iac-system'], ['DELETE', 'Namespace/iac-system'], ['DELETE', 'Namespace']]) {
      const res = await fetch(`${fake.base}/namespaces/default/${path}`, { method });
      assert.equal(res.status, 400, `${method} ${path}`);
    }
  } finally {
    await fake.close();
  }
});

test('headers are sent on every request', async () => {
  const fake = await startFakeServer();
  try {
    const client = createClient({ base: fake.base, headers: { Authorization: 'Bearer t' } });
    await client.probe({ write: true });
    await client.apply([]);
    await client.listNames('default', 'iac.chthonios.org/v1', 'ApiGroup');
    assert.ok(fake.state.requests.length >= 5);
    for (const r of fake.state.requests) assert.equal(r.headers.authorization, 'Bearer t');
  } finally {
    await fake.close();
  }
});
