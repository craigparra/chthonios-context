import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { createClient } from '../src/client.js';
import { readState } from '../src/state.js';
import { install, upgrade, uninstall, adopt, verify, status, plan, setEval, emptyNamespace } from '../src/commands.js';
import { startFakeServer } from './fake-server.js';
import { makeBundle, statement, CANARY } from './bundle-fixture.js';

const IAC = 'iac.chthonios.org/v1';
const cleanups = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()();
});

async function server() {
  const fake = await startFakeServer();
  cleanups.push(() => fake.close());
  return { fake, client: createClient({ base: fake.base }) };
}
function bundle(version, opts) {
  const b = makeBundle(version, opts);
  cleanups.push(() => rmSync(b.bundleDir, { recursive: true, force: true }));
  return b;
}
const ctxOf = (client, b, lines = []) => ({ client, ...b, log: (l) => lines.push(l) });

const resources = (fake) => [...fake.state.resources.values()];
const has = (fake, kind, namespace, name) => resources(fake).some((r) =>
  r.kind === kind && r.metadata.namespace === namespace && r.metadata.name.toLowerCase() === name.toLowerCase());
const inNs = (fake, ns) => resources(fake).filter((r) => r.metadata.namespace === ns);
const stateOf = async (client) => (await readState(client, CANARY)).kind;

test('install on an empty server installs and verifies', async () => {
  const { fake, client } = await server();
  const ctx = ctxOf(client, bundle('0.1.0'));
  const result = await install(ctx, { eval: 'none' });
  assert.equal(result.code, 0, JSON.stringify(result.summary));
  assert.equal(result.ok, true);
  assert.equal(await stateOf(client), 'installed');
  assert.ok(has(fake, 'CustomResourceDefinition', 'default', CANARY.name));
  assert.ok(!has(fake, 'Route', 'eval', 'evidence-topic'), 'eval none applies no Routes');
  const installed = JSON.parse(await client.getDocument('context', 'installed-manifest.json'));
  assert.equal(installed.version, '0.1.0');
  assert.equal(installed.eval, 'none');
  assert.equal((await verify(ctx)).code, 0);
});

test('install refuses an installed server', async () => {
  const { client } = await server();
  const ctx = ctxOf(client, bundle('0.1.0'));
  await install(ctx, { eval: 'none' });
  const result = await install(ctx, { eval: 'none' });
  assert.equal(result.code, 3);
  assert.match(result.summary.message, /already installed: use upgrade/);
});

test('install refuses a foreign server', async () => {
  const { fake, client } = await server();
  await client.apply([{ apiVersion: IAC, kind: 'CustomResourceDefinition', metadata: { name: CANARY.name }, spec: { apiVersion: 'rdfs.chthonios.org/v1', kind: 'Class' } }]);
  const before = resources(fake).length;
  const result = await install(ctxOf(client, bundle('0.1.0')), { eval: 'none' });
  assert.equal(result.code, 4);
  assert.match(result.summary.message, /loaded another way/);
  assert.equal(resources(fake).length, before, 'nothing applied');
});

test('install resumes after a failure', async () => {
  const { fake, client } = await server();
  const b = bundle('0.1.0');
  let armed = false;
  const failing = { ...client, apply(docs) {
    if (!armed && docs.some((d) => d.kind === 'Statement')) {
      armed = true;
      fake.failNext(99, 500, { land: false });
    }
    return client.apply(docs);
  } };
  const first = await install(ctxOf(failing, b), { eval: 'standalone' });
  assert.equal(first.code, 1);
  assert.equal(first.summary.failedStep, 'statements');
  assert.ok(first.summary.missing.length > 0);
  assert.ok(first.summary.errors.length > 0);
  assert.equal(await stateOf(client), 'resumable');
  fake.clearFailures();

  const second = await install(ctxOf(client, b), {});
  assert.equal(second.code, 0, JSON.stringify(second.summary));
  assert.equal(await stateOf(client), 'installed');
  assert.equal(JSON.parse(await client.getDocument('context', 'installed-manifest.json')).eval, 'standalone', 'resume keeps the stored eval');
  assert.ok(has(fake, 'Route', 'eval', 'evidence-topic'));
});

test('upgrade applies the new plan and removes dropped resources', async () => {
  const { fake, client } = await server();
  await install(ctxOf(client, bundle('0.1.0')), { eval: 'none' });
  const ctx = ctxOf(client, bundle('0.2.0', { statements: ['s1', 's2'] }));
  const result = await upgrade(ctx, {});
  assert.equal(result.code, 0, JSON.stringify(result.summary));
  assert.ok(!has(fake, 'Statement', 'rdfs', 's3'));
  assert.ok(has(fake, 'Statement', 'rdfs', 's1') && has(fake, 'Statement', 'rdfs', 's2'));
  const installed = JSON.parse(await client.getDocument('context', 'installed-manifest.json'));
  assert.equal(installed.state, 'installed');
  assert.equal(installed.version, '0.2.0');
  assert.equal((await verify(ctx)).code, 0);
});

test('upgrade removes a dropped namespace', async () => {
  const { fake, client } = await server();
  const first = await install(ctxOf(client, bundle('0.1.0', { xsd: 1200 })), { eval: 'none' });
  assert.equal(first.code, 0, JSON.stringify(first.summary));
  assert.equal(inNs(fake, 'xsd').length, 1200);
  const result = await upgrade(ctxOf(client, bundle('0.2.0')), {});
  assert.equal(result.code, 0, JSON.stringify(result.summary));
  assert.equal(inNs(fake, 'xsd').length, 0);
  assert.ok(!has(fake, 'Namespace', 'default', 'xsd'));
  assert.ok(!has(fake, 'CustomResourceDefinition', 'default', 'xsd-chthonios-org-v1-Datatype'));
  assert.ok(has(fake, 'Namespace', 'default', 'rdfs'));
});

test('upgrade refuses a downgrade and a same version', async () => {
  const { client } = await server();
  await install(ctxOf(client, bundle('0.2.0')), { eval: 'none' });
  const down = await upgrade(ctxOf(client, bundle('0.1.0')), {});
  assert.equal(down.code, 6);
  assert.match(down.summary.message, /newer pack 0\.2\.0/);
  const same = await upgrade(ctxOf(client, bundle('0.2.0')), {});
  assert.equal(same.code, 3);
  assert.match(same.summary.message, /already at 0\.2\.0/);
});

test('upgrade and uninstall on an empty server: nothing installed', async () => {
  const { client } = await server();
  const ctx = ctxOf(client, bundle('0.1.0'));
  assert.equal((await upgrade(ctx, {})).code, 7);
  assert.equal((await uninstall(ctx, { force: true })).code, 7);
  assert.equal((await setEval(ctx, { eval: 'standalone' })).code, 7);
});

test('uninstall without force deletes nothing', async () => {
  const { fake, client } = await server();
  const ctx = ctxOf(client, bundle('0.1.0'));
  await install(ctx, { eval: 'none' });
  const before = resources(fake).length;
  const result = await uninstall(ctx, {});
  assert.equal(result.code, 2);
  assert.equal(result.summary.counts.statements.Statement, 3);
  assert.equal(resources(fake).length, before);
  assert.equal(await stateOf(client), 'installed');
});

test('uninstall --force deletes only the pack', async () => {
  const { fake, client } = await server();
  const b = bundle('0.1.0', { xsd: 1200 });
  const ctx = ctxOf(client, b);
  await install(ctx, { eval: 'standalone' });
  await client.apply([{ apiVersion: IAC, kind: 'Namespace', metadata: { name: 'corpus' } }]);
  await client.apply([statement('corpus', 'mine')]);

  const result = await uninstall(ctx, { force: true });
  assert.equal(result.code, 0, JSON.stringify(result.summary));
  for (const ns of ['context', 'rdfs', 'eval', 'xsd']) {
    assert.deepEqual(inNs(fake, ns), [], `${ns} is empty`);
    assert.ok(!has(fake, 'Namespace', 'default', ns), `${ns} is gone`);
  }
  assert.deepEqual(resources(fake).filter((r) => r.kind === 'CustomResourceDefinition'), []);
  assert.ok(!has(fake, 'ResourceIndexPolicy', 'default', 'eval-chthonios-org-v1-Assessment'));
  assert.ok(has(fake, 'Statement', 'corpus', 'mine'), 'user data survives');
  assert.ok(has(fake, 'ApiGroup', 'default', 'iac.chthonios.org'), 'the core seed survives');
  assert.equal(await stateOf(client), 'empty');
});

test('uninstall refuses a foreign server', async () => {
  const { client } = await server();
  await client.apply([{ apiVersion: IAC, kind: 'CustomResourceDefinition', metadata: { name: CANARY.name }, spec: { apiVersion: 'rdfs.chthonios.org/v1', kind: 'Class' } }]);
  const result = await uninstall(ctxOf(client, bundle('0.1.0')), { force: true });
  assert.equal(result.code, 4);
  assert.equal(await stateOf(client), 'foreign');
});

test('setEval none removes the Routes', async () => {
  const { fake, client } = await server();
  const ctx = ctxOf(client, bundle('0.1.0'));
  await install(ctx, { eval: 'standalone' });
  assert.ok(has(fake, 'Route', 'eval', 'evidence-topic'));
  const result = await setEval(ctx, { eval: 'none' });
  assert.equal(result.code, 0, JSON.stringify(result.summary));
  assert.ok(!has(fake, 'Route', 'eval', 'evidence-topic'));
  assert.ok(!has(fake, 'Route', 'eval', 'statement-verbs'));
  assert.ok(!has(fake, 'ResourceIndexPolicy', 'default', 'eval-chthonios-org-v1-Assessment'));
  assert.equal(JSON.parse(await client.getDocument('context', 'installed-manifest.json')).eval, 'none');
  assert.equal((await verify(ctx)).code, 0);
});

test('setEval standalone adds them', async () => {
  const { fake, client } = await server();
  const ctx = ctxOf(client, bundle('0.1.0'));
  await install(ctx, { eval: 'none' });
  const result = await setEval(ctx, { eval: 'standalone' });
  assert.equal(result.code, 0, JSON.stringify(result.summary));
  const route = resources(fake).find((r) => r.kind === 'Route' && r.metadata.name === 'evidence-topic');
  assert.equal(route.spec.uri, 'standalone:topic');
  assert.ok(has(fake, 'ResourceIndexPolicy', 'default', 'eval-chthonios-org-v1-Assessment'));
  assert.equal(JSON.parse(await client.getDocument('context', 'installed-manifest.json')).eval, 'standalone');
  assert.equal((await verify(ctx)).code, 0);
});

test('verify lists what is missing', async () => {
  const { client } = await server();
  const ctx = ctxOf(client, bundle('0.1.0'));
  await install(ctx, { eval: 'none' });
  await client.deleteResource('context.chthonios.org/v1', 'Statement', 'rdfs', 's2');
  await client.deleteDocument('rdfs', 'index.md');
  const result = await verify(ctx);
  assert.equal(result.code, 1);
  assert.deepEqual(result.summary.missing.map((e) => e.name ?? e.document).sort(), ['index.md', 's2']);
});

// A hand-loaded server: the pack is there, the installed manifest isn't.
async function handLoaded(version, evalProfile = 'none', opts) {
  const s = await server();
  await install(ctxOf(s.client, bundle(version, opts)), { eval: evalProfile });
  await s.client.deleteDocument('context', 'installed-manifest.json');
  assert.equal(await stateOf(s.client), 'foreign');
  return s;
}
const manifestOf = async (client) => JSON.parse(await client.getDocument('context', 'installed-manifest.json'));

test('adopt records a hand-loaded server, and upgrade then manages it', async () => {
  const { fake, client } = await handLoaded('0.1.0');
  await client.deleteResource('context.chthonios.org/v1', 'Statement', 'rdfs', 's2');
  await client.apply([statement('rdfs', 'mine')]);
  await client.upload('context', 'DISCOVER.md', 'text/markdown', 'corpora');
  const ctx = ctxOf(client, bundle('0.1.0'));

  const planned = await plan(ctx, { command: 'adopt' });
  assert.equal(planned.code, 0);
  assert.equal(await stateOf(client), 'foreign', 'plan writes nothing');

  const before = fake.state.events.length;
  const result = await adopt(ctx, {});
  assert.equal(result.code, 0, JSON.stringify(result.summary));
  assert.deepEqual(result.summary, { state: 'foreign', eval: 'none', found: planned.summary.found, missing: { statements: { Statement: 1 } }, others: { rdfs: { Statement: 1 }, context: { Document: 1 } }, graphViews: 0 });
  assert.deepEqual(fake.state.events.slice(before).map((e) => e.name), ['installed-manifest.json'], 'only the manifest is written');
  const { entries } = await manifestOf(client);
  for (const name of ['s2', 'mine', 'DISCOVER.md']) assert.ok(!entries.some((e) => (e.name ?? e.document) === name), name);
  assert.equal((await verify(ctx)).code, 0);

  const up = await upgrade(ctx, {}); // the same version: an adopted server takes any
  assert.equal(up.code, 0, JSON.stringify(up.summary));
  assert.equal((await manifestOf(client)).version, '0.1.0');
  assert.ok(has(fake, 'Statement', 'rdfs', 's2'), 'the missing one is applied');
  assert.ok(has(fake, 'Statement', 'rdfs', 'mine'), "users' resources stay");
  assert.equal(await client.getDocument('context', 'DISCOVER.md'), 'corpora');
  assert.equal((await uninstall(ctx, { force: true })).code, 0);
  assert.equal(await stateOf(client), 'empty');
});

test('adopt reports old graph views as what upgrade deletes, not as left alone', async () => {
  const { fake, client } = await handLoaded('0.1.0');
  await addGraphView(client, 'rdfs');
  const lines = [];
  const ctx = ctxOf(client, bundle('0.1.0'), lines);
  const result = await adopt(ctx, {});
  assert.deepEqual(result.summary.others, {});
  assert.equal(result.summary.graphViews, 3, 'two Statements and index.html');
  assert.ok(lines.some((l) => /which upgrade deletes: 3/.test(l)) && !lines.some((l) => /left alone/.test(l)));
  assert.equal((await upgrade(ctx, {})).code, 0);
  assert.deepEqual(viewsIn(fake, 'rdfs'), []);
});

test('adopt on an installed server lets the same version be applied again, and keeps what upgrade must remove', async () => {
  const { fake, client } = await server();
  await install(ctxOf(client, bundle('0.1.0')), { eval: 'none' });
  const rebuilt = bundle('0.1.0', { statements: ['s1', 's2', 's4'] });
  rebuilt.bundle.hash = 'rebuilt';
  const ctx = ctxOf(client, rebuilt);
  const refused = await upgrade(ctx, {});
  assert.equal(refused.code, 3);
  assert.match(refused.summary.message, /different build.*adopt/);
  assert.equal((await adopt(ctx, {})).code, 0);
  assert.equal((await upgrade(ctx, {})).code, 0);
  assert.ok(has(fake, 'Statement', 'rdfs', 's4'));
  assert.ok(!has(fake, 'Statement', 'rdfs', 's3'), 'dropped since the recorded install');
});

test('adopt asks which wiring existing eval Routes are', async () => {
  const { fake, client } = await handLoaded('0.1.0', 'standalone');
  const ctx = ctxOf(client, bundle('0.1.0'));
  const refused = await adopt(ctx, {});
  assert.equal(refused.code, 2);
  assert.match(refused.summary.message, /--eval standalone or --eval full/);
  assert.equal(await stateOf(client), 'foreign');
  assert.equal((await adopt(ctx, { eval: 'standalone' })).code, 0);
  assert.equal((await manifestOf(client)).eval, 'standalone');
  assert.equal((await verify(ctx)).code, 0);
  assert.equal((await setEval(ctx, { eval: 'none' })).code, 0);
  assert.ok(!has(fake, 'Route', 'eval', 'evidence-topic'));
});

test('eval can be wired, then unwired, on a server adopted without it', async () => {
  const { fake, client } = await handLoaded('0.1.0');
  const ctx = ctxOf(client, bundle('0.1.0'));
  await adopt(ctx, {});
  assert.equal((await setEval(ctx, { eval: 'standalone' })).code, 0);
  assert.equal((await setEval(ctx, { eval: 'none' })).code, 0);
  assert.ok(!has(fake, 'Route', 'eval', 'evidence-topic'));
});

test('adopt refuses an empty, a newer and an interrupted server, and a listing that fails', async () => {
  const empty = await server();
  assert.equal((await adopt(ctxOf(empty.client, bundle('0.1.0')), {})).code, 7);

  const { client } = await server();
  await install(ctxOf(client, bundle('0.2.0')), { eval: 'none' });
  assert.equal((await adopt(ctxOf(client, bundle('0.1.0')), {})).code, 6);
  const before = await client.getDocument('context', 'installed-manifest.json');
  const failing = { ...client, listNames: async () => { throw Object.assign(new Error('GET answered 503'), { status: 503 }); } };
  assert.equal((await adopt(ctxOf(failing, bundle('0.2.0')), {})).code, 1);
  assert.equal(await client.getDocument('context', 'installed-manifest.json'), before, 'nothing recorded');
  await client.upload('context', 'installed-manifest.json', 'application/json', JSON.stringify({ ...JSON.parse(before), state: 'installing' }));
  assert.equal((await adopt(ctxOf(client, bundle('0.2.0')), {})).code, 5);
});

// Packs up to 0.1.4 put a generated graph view in each namespace: index.html, its bibo Document and Statements.
const BIBO = 'bibo.chthonios.org/v1';
async function addGraphView(client, ns) {
  await client.apply([{ apiVersion: IAC, kind: 'CustomResourceDefinition', metadata: { name: 'bibo-chthonios-org-v1-Document' }, spec: { apiVersion: BIBO, kind: 'Document' } }]);
  assert.equal(await client.apply([
    { apiVersion: BIBO, kind: 'Document', metadata: { name: 'index-html', namespace: ns }, spec: {} },
    statement(ns, 'index-html-dcterms-title'), statement(ns, 'index-html-a-dcmitype-InteractiveResource'),
  ]), 200);
  assert.equal(await client.upload(ns, 'index.html', 'text/html', '<html/>'), 200);
}
const viewsIn = (fake, ns) => inNs(fake, ns).filter((r) => /^index[.-]html/.test(r.metadata.name)).map((r) => r.metadata.name).sort();
const VIEW = ['index-html', 'index-html-a-dcmitype-InteractiveResource', 'index-html-dcterms-title', 'index.html'];

test('upgrade deletes graph views the manifest does not list, in the pack namespaces only', async () => {
  const { fake, client } = await server();
  await install(ctxOf(client, bundle('0.1.0')), { eval: 'none' });
  await client.apply([{ apiVersion: IAC, kind: 'Namespace', metadata: { name: 'corpus' } }]);
  for (const ns of ['context', 'rdfs', 'corpus']) await addGraphView(client, ns);
  assert.deepEqual(viewsIn(fake, 'rdfs'), VIEW);

  const ctx = ctxOf(client, bundle('0.2.0'));
  const planned = await plan(ctx, { command: 'upgrade' });
  assert.deepEqual(planned.summary.removals, { views: { Statement: 4, Document: 2 }, 'views-html': { Document: 2 } });
  assert.deepEqual(viewsIn(fake, 'rdfs'), VIEW, 'plan deletes nothing');

  const result = await upgrade(ctx, {});
  assert.equal(result.code, 0, JSON.stringify(result.summary));
  assert.deepEqual(viewsIn(fake, 'context'), []);
  assert.deepEqual(viewsIn(fake, 'rdfs'), []);
  assert.deepEqual(viewsIn(fake, 'corpus'), VIEW, "a corpus's own files are not the pack's");
  for (const s of ['s1', 's2', 's3']) assert.ok(has(fake, 'Statement', 'rdfs', s));
  assert.notEqual(await client.getDocument('rdfs', 'index.md'), null);
});

test('an upgrade that fails to delete a graph view can be resumed', async () => {
  const { fake, client } = await server();
  await install(ctxOf(client, bundle('0.1.0')), { eval: 'none' });
  await addGraphView(client, 'rdfs');
  const b = bundle('0.2.0');
  fake.failDeleteNext(1, 500);
  assert.equal((await upgrade(ctxOf(client, b), {})).code, 1);
  assert.equal(await stateOf(client), 'resumable');
  assert.equal((await upgrade(ctxOf(client, b), {})).code, 0);
  assert.deepEqual(viewsIn(fake, 'rdfs'), []);
});

// context/DISCOVER.md is the server's own data, written by the client toolkit: it's in no bundle or manifest.
const DISCOVER = '# Corpora\n\n| Namespace | Title | Covers | Parent |\n|---|---|---|---|\n| `context-payments` | Payments | Card rules | |\n';
const addDiscover = async (client) => assert.equal(await client.upload('context', 'DISCOVER.md', 'text/markdown', DISCOVER), 200);

test('upgrade leaves a DISCOVER.md it did not install alone', async () => {
  const { fake, client } = await server();
  await install(ctxOf(client, bundle('0.1.0')), { eval: 'none' });
  await addDiscover(client);
  const before = fake.state.events.length;
  // s3 is dropped, so the upgrade has something to remove
  const result = await upgrade(ctxOf(client, bundle('0.2.0', { statements: ['s1', 's2'] })), {});
  assert.equal(result.code, 0, JSON.stringify(result.summary));
  assert.ok(!has(fake, 'Statement', 'rdfs', 's3'));
  assert.equal(await client.getDocument('context', 'index.md'), '# context 0.2.0\n', "the pack's own document is replaced");
  assert.equal(await client.getDocument('context', 'DISCOVER.md'), DISCOVER);
  assert.deepEqual(fake.state.events.slice(before).filter((e) => e.name === 'DISCOVER.md'), [], 'never written or deleted');
  const { entries } = JSON.parse(await client.getDocument('context', 'installed-manifest.json'));
  assert.ok(!entries.some((e) => e.document === 'DISCOVER.md'), 'not adopted into the installed manifest');
});

test('verify does not report a DISCOVER.md it did not install', async () => {
  const { client } = await server();
  const ctx = ctxOf(client, bundle('0.1.0'));
  await install(ctx, { eval: 'none' });
  const without = await verify(ctx);
  await addDiscover(client);
  const result = await verify(ctx);
  assert.equal(result.code, 0, JSON.stringify(result.summary));
  assert.deepEqual(result.summary, without.summary);
  assert.equal(await client.getDocument('context', 'DISCOVER.md'), DISCOVER);
});

test('status and plan summarize without changing anything', async () => {
  const { fake, client } = await server();
  await install(ctxOf(client, bundle('0.1.0')), { eval: 'standalone' });
  const ctx = ctxOf(client, bundle('0.2.0', { statements: ['s1', 's2', 's4'] }));
  const before = resources(fake).length;
  const s = await status(ctx);
  assert.equal(s.code, 0);
  assert.equal(s.summary.cli, '0.2.0');
  assert.equal(s.summary.serverImage, 'craigparra/chthonios:test');
  assert.equal(s.summary.state, 'installed');
  assert.deepEqual(s.summary.installed, { version: '0.1.0', eval: 'standalone' });
  assert.deepEqual(s.summary.upgrade, { add: 1, remove: 1 });
  const p = await plan(ctx, { command: 'upgrade' });
  assert.equal(p.code, 0);
  assert.equal(p.summary.removals.statements.Statement, 1);
  assert.equal(p.summary.steps.statements, 3);
  assert.equal(resources(fake).length, before);
});

test('emptyNamespace pages through a namespace and treats a missing one as gone', async () => {
  const { fake, client } = await server();
  const ctx = ctxOf(client, bundle('0.1.0', { xsd: 1200 }));
  await install(ctx, { eval: 'none' });
  await emptyNamespace(client, 'xsd');
  assert.deepEqual(inNs(fake, 'xsd'), []);
  assert.ok(!has(fake, 'Namespace', 'default', 'xsd'));
  const failing = { ...client, listNamespace: async () => { throw Object.assign(new Error('gone'), { status: 404 }); } };
  await emptyNamespace(failing, 'xsd');
});

test('emptyNamespace stops when a pass deletes nothing', async () => {
  const { client } = await server();
  const ctx = ctxOf(client, bundle('0.1.0', { xsd: 10 }));
  await install(ctx, { eval: 'none' });
  const stuck = { ...client, deleteCollection: async () => 200 };
  await assert.rejects(emptyNamespace(stuck, 'xsd'), /xsd/);
});

// Arms `failNext(99, 500, {land: false})` at the first apply of a Statement.
function failAtStatements(fake, client) {
  let armed = false;
  return { ...client, apply(docs) {
    if (!armed && docs.some((d) => d.kind === 'Statement')) {
      armed = true;
      fake.failNext(99, 500, { land: false });
    }
    return client.apply(docs);
  } };
}
const keys = (fake) => resources(fake)
  .map((r) => [r.apiVersion, r.kind, r.metadata.namespace, r.metadata.name.toLowerCase()].join('|')).sort();

test('an interrupted upgrade from standalone to none removes the eval wiring on resume', async () => {
  const { fake, client } = await server();
  await install(ctxOf(client, bundle('0.1.0')), { eval: 'standalone' });
  const b = bundle('0.2.0', { statements: ['s1', 's2', 's4'] }); // s4 is new, so its failed apply stops the run
  const first = await upgrade(ctxOf(failAtStatements(fake, client), b), { eval: 'none' });
  assert.equal(first.code, 1);
  assert.equal(first.summary.failedStep, 'statements');
  assert.equal(await stateOf(client), 'resumable');
  fake.clearFailures();
  const second = await upgrade(ctxOf(client, b), {});
  assert.equal(second.code, 0, JSON.stringify(second.summary));
  assert.ok(!has(fake, 'Route', 'eval', 'evidence-topic'));
  assert.ok(!has(fake, 'Route', 'eval', 'statement-verbs'));
  assert.ok(!has(fake, 'ResourceIndexPolicy', 'default', 'eval-chthonios-org-v1-Assessment'));
  assert.equal(JSON.parse(await client.getDocument('context', 'installed-manifest.json')).eval, 'none');
});

test('an interrupted upgrade resumes and completes', async () => {
  const reference = await server();
  await install(ctxOf(reference.client, bundle('0.1.0')), { eval: 'standalone' });
  assert.equal((await upgrade(ctxOf(reference.client, bundle('0.2.0', { statements: ['s1', 's2'] })), {})).code, 0);

  const { fake, client } = await server();
  await install(ctxOf(client, bundle('0.1.0')), { eval: 'standalone' });
  const b = bundle('0.2.0', { statements: ['s1', 's2'] });
  fake.failDeleteNext(1, 500); // the removal of s3
  const first = await upgrade(ctxOf(client, b), {});
  assert.equal(first.code, 1);
  assert.equal(await stateOf(client), 'resumable');
  const second = await upgrade(ctxOf(client, b), {});
  assert.equal(second.code, 0, JSON.stringify(second.summary));
  assert.equal(await stateOf(client), 'installed');
  assert.ok(!has(fake, 'Statement', 'rdfs', 's3'));
  assert.deepEqual(keys(fake), keys(reference.fake));
});

test('an interrupted uninstall can be rerun', async () => {
  const { fake, client } = await server();
  const ctx = ctxOf(client, bundle('0.1.0'));
  await install(ctx, { eval: 'standalone' });
  let failed = false;
  const failing = { ...client, async deleteNamespace(ns) {
    if (ns === 'context' && !failed) {
      failed = true;
      return 500;
    }
    return client.deleteNamespace(ns);
  } };
  const first = await uninstall({ ...ctx, client: failing }, { force: true });
  assert.equal(first.code, 1);
  assert.deepEqual(resources(fake).filter((r) => r.kind === 'CustomResourceDefinition'), [], 'the CRDs were deleted');
  const second = await uninstall(ctx, { force: true });
  assert.equal(second.code, 0, JSON.stringify(second.summary));
  assert.equal(await stateOf(client), 'empty');
  assert.deepEqual(inNs(fake, 'context'), []);
});

test('emptyNamespace on a namespace that is already gone', async () => {
  const { fake, client } = await server();
  await install(ctxOf(client, bundle('0.1.0')), { eval: 'none' });
  await emptyNamespace(client, 'rdfs');
  assert.equal(await client.deleteNamespace('rdfs'), 404, 'the fake answers 404 for a namespace that is gone');
  await emptyNamespace(client, 'rdfs');
  assert.ok(!has(fake, 'Namespace', 'default', 'rdfs'));
});

test('install and upgrade refuse to resume an interrupted install of a newer version (exit 6)', async () => {
  const { fake, client } = await server();
  await install(ctxOf(client, bundle('0.1.0')), { eval: 'none' });
  const newer = bundle('0.2.0', { statements: ['s1', 's2', 's4'] });
  const first = await upgrade(ctxOf(failAtStatements(fake, client), newer), { eval: 'none' });
  assert.equal(first.code, 1);
  assert.equal(await stateOf(client), 'resumable');
  fake.clearFailures();
  const before = keys(fake);
  for (const command of [install, upgrade]) {
    const result = await command(ctxOf(client, bundle('0.1.0')), {});
    assert.equal(result.code, 6, command.name);
    assert.match(result.summary.message, /0\.2\.0/);
    assert.match(result.summary.message, /resume it with 0\.2\.0 or newer/);
  }
  assert.deepEqual(keys(fake), before, 'nothing changed');
  assert.equal(await stateOf(client), 'resumable');
  assert.equal((await install(ctxOf(client, newer), {})).code, 0, 'the same or a newer CLI resumes');
});

function revisionTermCount(fake) {
  return inNs(fake, 'context').filter((r) => r.apiVersion === 'owl.chthonios.org/v1' &&
    ['ObjectProperty', 'DatatypeProperty'].includes(r.kind)).length;
}

test('fresh install owns the revision terms and uploads the context overview', async () => {
  const { fake, client } = await server();
  const ctx = ctxOf(client, bundle('0.2.0', { revisions: true }));
  assert.equal((await install(ctx, { eval: 'none' })).code, 0);
  assert.equal(revisionTermCount(fake), 6);
  assert.equal((await manifestOf(client)).entries.filter((e) => e.step === 'status').length, 6);
  assert.match(await client.getDocument('context', 'index.md'), /Historical references/);
  assert.equal((await verify(ctx)).code, 0);
});

test('upgrade owns revision terms', async () => {
  const { fake, client } = await server();
  assert.equal((await install(ctxOf(client, bundle('0.1.0')), { eval: 'none' })).code, 0);
  const before = revisionTermCount(fake);
  const ctx = ctxOf(client, bundle('0.2.0', { revisions: true }));
  assert.equal((await upgrade(ctx, {})).code, 0);
  const after = revisionTermCount(fake);
  assert.equal((await manifestOf(client)).entries.filter((e) => e.step === 'status').length, 6);
  assert.equal((await verify(ctx)).code, 0);
  assert.equal((await uninstall(ctx, { force: true })).code, 0);
  assert.deepEqual([before, after, revisionTermCount(fake)], [0, 6, 0]);
});
