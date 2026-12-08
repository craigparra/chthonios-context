import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { stringify } from 'yaml';
import { createClient } from '../src/client.js';
import { runStep, runPlan } from '../src/engine.js';
import { startFakeServer } from './fake-server.js';

const API = 'ex.chthonios.org/v1';
const IAC = 'iac.chthonios.org/v1';
const crd = { apiVersion: IAC, kind: 'CustomResourceDefinition', metadata: { name: 'ex-chthonios-org-v1-Thing' }, spec: { apiVersion: API, kind: 'Thing' } };
const thing = (name) => ({ apiVersion: API, kind: 'Thing', metadata: { name, namespace: 'ex' } });
const route = (name) => ({ apiVersion: IAC, kind: 'Route', metadata: { name, namespace: 'eval' }, spec: {} });
const policy = { apiVersion: IAC, kind: 'ResourceIndexPolicy', metadata: { name: 'assessment' } };

let fake, client, dir;
const write = (file, ...docs) => {
  mkdirSync(dirname(join(dir, file)), { recursive: true });
  writeFileSync(join(dir, file), docs.map((d) => stringify(d)).join('---\n'));
};
const applies = () => fake.state.requests.filter((r) => r.method === 'POST' && r.url.endsWith('/resources')).length;
const things = () => [...fake.state.resources.values()].filter((r) => r.kind === 'Thing').map((r) => r.metadata.name).sort();

beforeEach(async () => {
  fake = await startFakeServer();
  client = createClient({ base: fake.base });
  dir = mkdtempSync(join(tmpdir(), 'engine-'));
  write('crd.yaml', crd);
  write('things.yaml', thing('a'), thing('b'), thing('c'));
});
afterEach(async () => {
  await fake.close();
  rmSync(dir, { recursive: true, force: true });
});

const kinds = { id: 'kinds', type: 'apply', files: ['crd.yaml'] };
const instances = (extra = {}) => ({ id: 'things', type: 'apply', files: ['things.yaml'], ...extra });

test('apply re-applies what a failed batch dropped', async () => {
  await runStep(client, dir, kinds, { eval: 'none' });
  fake.failNext(1, 504, { land: false });
  const result = await runStep(client, dir, instances({ batch: 2 }), { eval: 'none' });
  assert.equal(result.ok, true);
  assert.deepEqual(things(), ['a', 'b', 'c']);
});

test('a 504 batch that landed is not re-applied', async () => {
  await runStep(client, dir, kinds, { eval: 'none' });
  const before = applies();
  fake.failNext(1, 504, { land: true });
  const result = await runStep(client, dir, instances(), { eval: 'none' });
  assert.equal(result.ok, true);
  assert.equal(applies() - before, 1);
  assert.deepEqual(things(), ['a', 'b', 'c']);
});

test('apply reports what is still missing', async () => {
  await runStep(client, dir, kinds, { eval: 'none' });
  fake.failNext(99, 500, { land: false });
  const result = await runStep(client, dir, instances({ batch: 2 }), { eval: 'none' });
  assert.equal(result.ok, false);
  assert.deepEqual(result.missing.map((m) => m.name).sort(), ['a', 'b', 'c']);
  assert.deepEqual(result.missing[0], { step: 'things', apiVersion: API, kind: 'Thing', namespace: 'ex', name: result.missing[0].name });
});

test('kinds before instances', async () => {
  const plan = { steps: [kinds, instances()] };
  const result = await runPlan(client, dir, plan, { eval: 'none' });
  assert.deepEqual(result, { ok: true, missing: [], errors: [] });
  assert.ok(fake.state.resources.has([IAC, 'CustomResourceDefinition', 'default', crd.metadata.name.toLowerCase()].join('\u0000')));
  assert.deepEqual(things(), ['a', 'b', 'c']);
});

test('runPlan stops at the first failed step', async () => {
  // no CRD step first: the instances are refused, so the failing step is named and the next never runs
  const plan = { steps: [instances(), { id: 'late', type: 'apply', files: ['crd.yaml'] }] };
  const result = await runPlan(client, dir, plan, { eval: 'none' });
  assert.equal(result.ok, false);
  assert.equal(result.failedStep, 'things');
  assert.equal(result.missing.length, 3);
  assert.equal(fake.state.resources.size, 2); // only the fake's seeded ApiGroup and Namespace
});

test('an upload that is refused fails the step', async () => {
  await fake.close();
  fake = await startFakeServer({ maxDocumentSize: 4 });
  client = createClient({ base: fake.base });
  mkdirSync(join(dir, 'ex'));
  writeFileSync(join(dir, 'ex/index.md'), 'much too large');
  writeFileSync(join(dir, 'ex/small.md'), 'ok');
  const step = {
    id: 'documents', type: 'upload',
    documents: [
      { file: 'ex/index.md', namespace: 'ex', contentType: 'text/markdown' },
      { file: 'ex/small.md', namespace: 'ex', contentType: 'text/markdown' },
    ],
  };
  const result = await runStep(client, dir, step, { eval: 'none' });
  assert.equal(result.ok, false);
  assert.deepEqual(result.missing, [{ step: 'documents', document: 'index.md', namespace: 'ex' }]);
  assert.ok(fake.state.documents.has('ex/small.md'));
});

const evalStep = {
  id: 'eval', type: 'routes', when: 'eval',
  files: ['assessment.yaml'],
  profiles: { standalone: 'routes-standalone.yaml', full: 'routes-full.yaml' },
};

test('routes are deleted and created, never updated', async () => {
  write('assessment.yaml', policy);
  write('routes-standalone.yaml', route('r1'), route('r2'));
  const opts = { eval: 'standalone' };
  assert.equal((await runStep(client, dir, evalStep, opts)).ok, true);
  assert.equal((await runStep(client, dir, evalStep, opts)).ok, true);
  for (const name of ['r1', 'r2']) {
    const ops = fake.state.events.filter((e) => e.kind === 'Route' && e.name === name).map((e) => e.op);
    assert.deepEqual(ops, ['create', 'delete', 'create']);
  }
});

test('a route whose delete fails is not applied and is reported missing', async () => {
  write('assessment.yaml', policy);
  write('routes-standalone.yaml', route('r1'), route('r2'));
  const opts = { eval: 'standalone' };
  await runStep(client, dir, evalStep, opts);
  fake.failDeleteNext(1, 500); // r1's delete
  const result = await runStep(client, dir, evalStep, opts);
  assert.equal(result.ok, false);
  assert.deepEqual(result.missing, [{ step: 'eval', apiVersion: IAC, kind: 'Route', namespace: 'eval', name: 'r1' }]);
  assert.deepEqual(result.errors.map((e) => [e.file, e.status]), [['routes-standalone.yaml', 500]]);
  const ops = (name) => fake.state.events.filter((e) => e.kind === 'Route' && e.name === name).map((e) => e.op);
  assert.deepEqual(ops('r1'), ['create']); // not deleted, not updated
  assert.deepEqual(ops('r2'), ['create', 'delete', 'create']);
});

test('apply errors are reported with their status', async () => {
  await runStep(client, dir, kinds, { eval: 'none' });
  fake.failNext(99, 400, { land: false });
  const result = await runStep(client, dir, instances(), { eval: 'none' });
  assert.equal(result.ok, false);
  assert.deepEqual(result.errors, [{ step: 'things', file: 'things.yaml', status: 400, message: 'HTTP 400' }]);
});

test('a listing failure is reported, not just counted missing', async () => {
  // the kind has no CRD, so the server refuses both the apply and the listing with 400
  const result = await runStep(client, dir, instances(), { eval: 'none' });
  assert.equal(result.ok, false);
  assert.equal(result.missing.length, 3);
  assert.equal(result.errors.length, 1);
  assert.equal(result.errors[0].file, 'things.yaml');
  assert.equal(result.errors[0].status, 400);
  assert.match(result.errors[0].message, /GET .*answered 400/);
});

test('an upload that throws is reported', async () => {
  const step = { id: 'documents', type: 'upload', documents: [{ file: 'ex/absent.md', namespace: 'ex', contentType: 'text/markdown' }] };
  const result = await runStep(client, dir, step, { eval: 'none' });
  assert.equal(result.ok, false);
  assert.equal(result.errors[0].document, 'absent.md');
  assert.match(result.errors[0].message, /ENOENT/);
});

test('the eval step is skipped without eval', async () => {
  write('assessment.yaml', policy);
  write('routes-standalone.yaml', route('r1'));
  const result = await runStep(client, dir, evalStep, { eval: 'none' });
  assert.deepEqual(result, { ok: true, missing: [], errors: [] });
  assert.equal(applies(), 0);
  assert.equal([...fake.state.resources.values()].some((r) => r.kind === 'Route' || r.kind === 'ResourceIndexPolicy'), false);
});

test('onProgress reports each batch', async () => {
  await runStep(client, dir, kinds, { eval: 'none' });
  const events = [];
  await runStep(client, dir, instances({ batch: 2 }), { eval: 'none', onProgress: (e) => events.push(e) });
  assert.deepEqual(events.map((e) => [e.step, e.phase, e.done, e.total]), [['things', 'apply', 2, 3], ['things', 'apply', 3, 3]]);
});
