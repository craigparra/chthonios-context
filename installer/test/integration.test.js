// End to end against a real chthonios container. Opt-in: CHTHONIOS_IT=1 (npm run test:integration), after
// npm run bundle. CHTHONIOS_IT_IMAGE overrides the bundle's server image. The tests run in order and share
// the container; the container's logs are never read (they carry a generated passphrase).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { parseAllDocuments } from 'yaml';
import { createClient } from '../src/client.js';
import { key, readExample, visibleGraph } from './memory-profile.js';

const enabled = process.env.CHTHONIOS_IT === '1';
const run = promisify(execFile);
const BIN = fileURLToPath(new URL('../bin/chthonios-context.js', import.meta.url));
const BUNDLE = fileURLToPath(new URL('../bundle/', import.meta.url));
const PORT = Number(process.env.CHTHONIOS_IT_PORT ?? 8190);
const NAME = PORT === 8190 ? 'ctx-installer-it' : `ctx-installer-it-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}/iac`;
const IAC = 'iac.chthonios.org/v1';
const CTX = 'context.chthonios.org/v1';
const NOTE = 'it.chthonios.org/v1';
const MINUTE = 60 * 1000;

const readJson = (f) => JSON.parse(readFileSync(new URL(`../bundle/${f}`, import.meta.url), 'utf8'));
const client = createClient({ base: BASE });

// Runs the CLI against the container; its output goes to the test's diagnostics only on failure.
const cli = (...args) => new Promise((resolve) => {
  const child = spawn(process.execPath, [BIN, ...args, '--server', BASE], { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (d) => { output += d; });
  child.stderr.on('data', (d) => { output += d; });
  child.on('close', (code) => resolve({ code, output }));
});
const assertExit = (r, code) => assert.equal(r.code, code, `exit ${r.code}, wanted ${code}:\n${r.output.slice(-4000)}`);

const docker = (...args) => run('docker', args, { maxBuffer: 1024 * 1024 });
let containerId;

if (enabled) {
  before(async () => {
    assert.ok(existsSync(`${BUNDLE}bundle.json`), 'no bundle: run npm run bundle first');
    const image = process.env.CHTHONIOS_IT_IMAGE ?? readJson('bundle.json').serverImage;
    const { stdout } = await docker('run', '-d', '--rm', '--name', NAME, '-p', `127.0.0.1:${PORT}:8080`,
      '-e', 'CHTHONIOS_SERVICE_IAC_DOCUMENT_STORES_DEFAULT_MAX_SIZE=20000000', image);
    containerId = stdout.trim();
    const deadline = Date.now() + 180 * 1000;
    let last = null;
    while (Date.now() < deadline) {
      last = await client.probe().catch((e) => ({ ok: false, reason: e.message }));
      if (last.ok) return;
      await new Promise((r) => setTimeout(r, 2000));
    }
    throw new Error(`${image} on :${PORT} was not ready in 180 s: ${last?.reason}`);
  }, { timeout: 5 * MINUTE });

  after(async () => {
    if (containerId) await docker('rm', '-f', containerId);
  }, { timeout: MINUTE });
}

const it = (name, fn, timeout = 5 * MINUTE) => test(name, { skip: !enabled && 'set CHTHONIOS_IT=1', timeout }, fn);

it("the client's assumptions hold", async () => {
  const ns = 'it-check';
  assert.equal(await client.apply([{ apiVersion: IAC, kind: 'Namespace', metadata: { name: ns } }]), 200);

  // A JSON document uploads, reads back, is replaced by a re-upload and deletes.
  assert.equal(await client.upload(ns, 'a.json', 'application/json', JSON.stringify({ v: 1 })), 200);
  assert.deepEqual(JSON.parse(await client.getDocument(ns, 'a.json')), { v: 1 });
  assert.equal(await client.upload(ns, 'a.json', 'application/json', JSON.stringify({ v: 2 })), 200);
  assert.deepEqual(JSON.parse(await client.getDocument(ns, 'a.json')), { v: 2 });
  assert.equal(await client.deleteDocument(ns, 'a.json'), 200);
  assert.equal(await client.getDocument(ns, 'a.json'), null);
  assert.equal(await client.deleteDocument(ns, 'a.json'), 404);

  // listNamespace lists every kind in the namespace; deleteCollection removes one kind, by its list path (the
  // pack's CRDs carry it as an alias) for a custom kind.
  const crd = { apiVersion: IAC, kind: 'CustomResourceDefinition', metadata: { name: 'it-chthonios-org-v1-Note' },
    spec: { apiVersion: NOTE, kind: 'Note', aliases: ['it-note', 'it-notes'] } };
  assert.equal(await client.apply([crd]), 200);
  const note = (name) => ({ apiVersion: NOTE, kind: 'Note', metadata: { name, namespace: ns }, spec: { text: name } });
  assert.equal(await client.apply([note('n1'), note('n2')]), 200);
  for (const f of ['b.txt', 'c.txt']) assert.equal(await client.upload(ns, f, 'text/plain', f), 200);
  const names = async () => (await client.listNamespace(ns, 100)).map((i) => `${i.kind}/${i.name}`).sort();
  assert.deepEqual(await names(), ['Document/b.txt', 'Document/c.txt', 'Note/n1', 'Note/n2']);
  assert.deepEqual([...await client.listNames(ns, NOTE, 'Note')].sort(), ['n1', 'n2']);
  assert.equal(await client.deleteCollection(ns, NOTE, 'Note', 100), 200);
  assert.deepEqual(await names(), ['Document/b.txt', 'Document/c.txt']);
  assert.equal(await client.deleteCollection(ns, IAC, 'Document', 1), 200);
  assert.equal((await names()).length, 1, 'a collection delete takes at most limit items');
  assert.equal(await client.apply([note('n3')]), 200);

  // deleteNamespace takes the rest and the Namespace; a namespace that is gone lists empty and deletes as 404.
  const code = await client.deleteNamespace(ns);
  assert.ok(code >= 200 && code < 300, `deleteNamespace answered ${code}`);
  assert.equal(await client.exists(IAC, 'Namespace', null, ns), false);
  assert.deepEqual(await client.listNamespace(ns, 100), []);
  assert.equal(await client.deleteNamespace(ns), 404);
  assert.equal(await client.deleteResource(IAC, 'CustomResourceDefinition', null, crd.metadata.name), 200);
});

it('install --eval none --yes', async () => {
  assertExit(await cli('install', '--eval', 'none', '--yes'), 0);
  assertExit(await cli('verify', '--yes'), 0);

  const expected = {};
  for (const e of readJson('manifest.json').entries) {
    if (e.kind === 'Statement' && e.apiVersion === CTX && e.step === 'statements') {
      expected[e.namespace] = (expected[e.namespace] ?? 0) + 1;
    }
  }
  const actual = {};
  for (const ns of Object.keys(expected)) {
    const res = await fetch(`${BASE}/namespaces/${ns}/Statement?apiVersion=${encodeURIComponent(CTX)}&limit=1`);
    assert.equal(res.status, 200, `listing ${ns} Statements answered ${res.status}`);
    actual[ns] = (await res.json()).metadata.count;
  }
  assert.deepEqual(actual, expected);
}, 60 * MINUTE);

it('claim installs both kinds and linked definitions without examples', async () => {
  await assertDemoAbsent('claim-demo');
  for (const kind of ['Claim', 'Promotion']) {
    assert.ok(await client.exists(IAC, 'CustomResourceDefinition', null, 'claim-chthonios-org-v1-' + kind), kind);
  }
  const page = await client.getDocument('claim', 'index.md');
  assert.match(page, /\]\(\.\.\/context\/index\.md\)/);
  assert.match(page, /\]\(index\.ttl\)/);
  assert.match(await client.getDocument('claim', 'index.ttl'), /claim:Claim a owl:Class/);
  await checkLinks('claim', page);
  const catalogue = await client.getDocument('context', 'index.md');
  assert.match(catalogue, /\]\(\.\.\/claim\/index\.md\)/);
  await checkLinks('context', catalogue);
});

it('lesson installs five kinds and linked definitions without examples', async () => {
  await assertDemoAbsent('lesson-demo');
  for (const kind of ['Contribution', 'Lesson', 'LessonRevision', 'Adoption', 'AccountOfUse']) {
    assert.ok(await client.exists(IAC, 'CustomResourceDefinition', null, 'lesson-chthonios-org-v1-' + kind), kind);
  }
  const page = await client.getDocument('lesson', 'index.md');
  assert.match(page, /\]\(\.\.\/context\/index\.md\)/);
  assert.match(page, /\]\(index\.ttl\)/);
  assert.match(await client.getDocument('lesson', 'index.ttl'), /lesson:Lesson a owl:Class/);
  await checkLinks('lesson', page);
  const catalogue = await client.getDocument('context', 'index.md');
  assert.match(catalogue, /\]\(\.\.\/lesson\/index\.md\)/);
});

it('commitment is installed without examples', async () => {
  assert.equal(await client.exists(IAC, 'Namespace', null, 'commitment-demo'), false);
  const page = await client.getDocument('commitment', 'index.md');
  assert.match(page, /Commitment/);
  assert.match(await client.getDocument('commitment', 'index.ttl'), /commitment:Commitment a owl:Class/);
  for (const kind of ['Requirement', 'Obligation', 'Commitment', 'Coverage', 'Determination', 'Decision', 'Effect']) {
    assert.ok(await client.exists(IAC, 'CustomResourceDefinition', null, 'commitment-chthonios-org-v1-' + kind), kind);
  }
  assert.match(page, /\]\(\.\.\/context\/index\.md\)/);
  await checkLinks('commitment', page);
});

it('Orders queries track transfer effects', async () => {
  const namespace = 'commitment-demo';
  const directory = new URL('../../commitment/examples/', import.meta.url);
  const stages = readGuide(directory, namespace, [['orders.yaml', 2], ['handover.yaml', 2]]);
  assert.deepEqual(stages.get('orders.yaml')[1].expected, []);
  assert.deepEqual(stages.get('handover.yaml')[1].expected, ['transfer-end', 'transfer-placement', 'transfer-start']);
  await assertDemoAbsent(namespace);
  assert.equal(await client.apply([{ apiVersion: IAC, kind: 'Namespace', metadata: { name: namespace } }]), 200);
  try {
    for (const [file, queries] of stages) {
      const docs = readExample([new URL(file, directory)]);
      for (const doc of docs) assert.equal(doc.metadata.namespace, namespace);
      assert.equal(await client.apply(docs), 200, file);
      await checkQueries(queries);
    }
  } finally {
    const code = await client.deleteNamespace(namespace);
    assert.ok(code >= 200 && code < 300, `deleteNamespace answered ${code}`);
    await assertDemoAbsent(namespace);
  }
});

it('memory is installed without sample records', async () => {
  const page = await client.getDocument('memory', 'index.md');
  assert.match(page, /Recollection/);
  assert.match(await client.getDocument('memory', 'index.ttl'), /memory:Recollection/);
  assert.ok(await client.exists(IAC, 'CustomResourceDefinition', null, 'memory-chthonios-org-v1-Recollection'));
  await assertDemoAbsent(demo);

  assert.match(page, /\[MemoryTypeScheme\]\(\.\.\/\.\.\/namespaces\/memory\/ConceptScheme\/MemoryTypeScheme\?/);
  await checkLinks('memory', page);
});

async function checkLinks(namespace, page) {
  for (const [, href] of page.matchAll(/\]\(([^)]+)\)/g)) {
    if (namespace === 'context' && /^https?:/.test(href)) continue; // External citations
    const url = new URL(href, `${BASE}/documents/${namespace}/index.md`);
    assert.ok(url.href.startsWith(BASE + '/'), href);
    if (url.pathname.startsWith('/iac/kinds/') || url.pathname.startsWith('/iac/namespaces/')) {
      assert.equal(url.searchParams.getAll('apiVersion').length, 1, href);
    }
    const res = await fetch(url, { redirect: 'error' });
    if (namespace === 'context' && href === 'DISCOVER.md' && res.status === 404) continue;
    assert.equal(res.status, 200, href);
    const content = await res.text();
    if (url.hash) assert.ok(content.toLowerCase().includes('# ' + url.hash.slice(1).replaceAll('-', ' ')), href);
    if (namespace === 'memory' && url.pathname.includes('/ConceptScheme/')) {
      assert.equal(url.searchParams.get('apiVersion'), 'skos.chthonios.org/v1');
      assert.equal(JSON.parse(content).metadata.name.toLowerCase(), 'memorytypescheme');
    }
  }
}

const demo = 'memory-demo';
const examples = new URL('../../memory/examples/', import.meta.url);

async function assertDemoAbsent(namespace) {
  const url = `${BASE}/namespaces/default/Namespace/${namespace}?apiVersion=${encodeURIComponent(IAC)}`;
  const res = await fetch(url, { redirect: 'error' });
  await res.arrayBuffer();
  assert.equal(res.status, 404, `GET ${url} answered ${res.status}`);
}

// Run the requests as printed, including empty result sets. Fail on a missing
// expectation or stage so an edit to the guide cannot silently drop coverage.
function readGuide(directoryURL, namespace, expectedStageCounts) {
  const guide = readFileSync(new URL('README.md', directoryURL), 'utf8');
  const stages = new Map();
  let queries;
  const lines = guide.split(/\r?\n/);
  for (const [i, line] of lines.entries()) {
    const heading = line.match(/^## \d+\. ([-a-z]+\.yaml)$/);
    if (heading) {
      assert.ok(!stages.has(heading[1]), line);
      queries = [];
      stages.set(heading[1], queries);
    }
    if (!line.startsWith('GET ')) continue;
    assert.match(lines[i - 1], /^# Expected( [\w-]+)*$/);
    const expected = lines[i - 1].toLowerCase().split(' ').slice(2).sort();
    const url = new URL(BASE + line.slice(4));
    assert.ok(url.href.startsWith(`${BASE}/namespaces/${namespace}/`) && url.searchParams.get('apiVersion'), line);
    assert.match(url.pathname, /^\/iac\/namespaces\/[-\w]+\/[-\w]+(?:\/[-\w]+)?$/);
    assert.equal(url.searchParams.getAll('apiVersion').length, 1, line);
    if (url.pathname.endsWith('/statements')) assert.equal(url.searchParams.get('apiVersion'), CTX, line);
    queries.push({ url, expected });
  }
  assert.deepEqual([...stages].map(([file, gets]) => [file, gets.length]), expectedStageCounts);
  return stages;
}

async function checkQueries(queries) {
  for (const { url, expected } of queries) {
    const res = await fetch(url, { redirect: 'error' });
    assert.equal(res.status, 200, url.href);
    const resource = await res.json();
    const items = resource.spec.items ?? [resource];
    if (resource.spec.items) assert.equal(items.length, resource.metadata.count, url.href);
    assert.deepEqual(items.map(item => item.metadata.name.toLowerCase()).sort(), expected, url.href);
  }
}

function resourceKey({ apiVersion, kind, metadata: { namespace, name } }) {
  return key({ apiVersion, kind, namespace, name });
}

async function ledgerView(grants) {
  const res = await fetch(`${BASE}/namespaces/${demo}/-/resources?limit=100`, { redirect: 'error' });
  assert.equal(res.status, 200);
  const { metadata, spec } = await res.json();
  assert.equal(spec.items.length, metadata.count);
  const resources = new Map(spec.items.map(doc => [resourceKey(doc), doc]));
  return visibleGraph(resources, grants);
}

it('the Ledger queries resolve at each stage without scoring', async () => {
  const stages = readGuide(examples, demo, [
    ['acceptance.yaml', 10], ['ledger.yaml', 11], ['private-response.yaml', 3],
    ['correction.yaml', 9], ['preservation.yaml', 5],
  ]);
  await assertDemoAbsent(demo);
  assert.equal(await client.apply([{ apiVersion: IAC, kind: 'Namespace', metadata: { name: demo } }]), 200);
  try {
    let grants, original;
    for (const [file, queries] of stages) {
      const docs = readExample([new URL(file, examples)]);
      for (const doc of docs) assert.equal(doc.metadata.namespace, demo);
      assert.equal(await client.apply(docs), 200, file);
      await checkQueries(queries);
      // Model the reader's grants locally. Compare complete stored resources,
      // including claim status, score and service revision, across the challenge.
      if (file === 'ledger.yaml') {
        grants = { read: new Set(docs.map(resourceKey)) };
        original = await ledgerView(grants);
        assert.deepEqual(new Set(original.keys()), grants.read);
      } else if (file === 'private-response.yaml') {
        await checkQueries(stages.get('ledger.yaml'));
        assert.deepEqual(await ledgerView(grants), original);
      }
    }
  } finally {
    const code = await client.deleteNamespace(demo);
    assert.ok(code >= 200 && code < 300, `deleteNamespace answered ${code}`);
    await assertDemoAbsent(demo);
  }
});

it('install again is refused', async () => {
  assertExit(await cli('install', '--eval', 'none', '--yes'), 3);
});

it('uninstall --force --yes', async () => {
  assertExit(await cli('uninstall', '--force', '--yes'), 0);
  const { canary } = readJson('bundle.json');
  assert.equal(await client.exists(canary.apiVersion, canary.kind, null, canary.name), false);
  const namespaces = readJson('manifest.json').entries.filter((e) => e.apiVersion === IAC && e.kind === 'Namespace');
  assert.ok(namespaces.length > 0);
  for (const e of namespaces) {
    assert.deepEqual(await client.listNamespace(e.name, 10), [], `namespace ${e.name} still lists resources`);
    assert.equal(await client.exists(IAC, 'Namespace', null, e.name), false, `Namespace ${e.name} remains`);
  }
  assert.equal(await client.exists(IAC, 'ApiGroup', null, 'iac.chthonios.org'), true);

  // The API groups the pack's CRDs created went with them, and so did the pack's own -context schemas.
  const crds = readJson('plan.json').steps.filter((s) => s.type === 'apply').flatMap((s) => s.files)
    .flatMap((f) => parseAllDocuments(readFileSync(`${BUNDLE}${f}`, 'utf8')).map((d) => d.toJS()))
    .filter((d) => d?.apiVersion === IAC && d.kind === 'CustomResourceDefinition');
  const groups = [...new Set(crds.map((d) => d.spec.apiVersion.split('/')[0]))];
  assert.ok(groups.includes('rdfs.chthonios.org'));
  const leftGroups = [];
  for (const g of groups) if (await client.exists(IAC, 'ApiGroup', null, g)) leftGroups.push(g);
  assert.deepEqual(leftGroups, [], 'ApiGroups left behind');
  const schemas = readJson('manifest.json').entries.filter((e) => e.kind === 'ResourceSchema' && /-context$/i.test(e.name));
  assert.ok(schemas.length > 0);
  const leftSchemas = [];
  for (const e of schemas) if (await client.exists(IAC, 'ResourceSchema', null, e.name)) leftSchemas.push(e.name);
  assert.deepEqual(leftSchemas, [], '-context ResourceSchemas left behind');
}, 30 * MINUTE);
