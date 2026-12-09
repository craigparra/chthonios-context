import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { parseArgs } from '../src/cli.js';
import { startFakeServer } from './fake-server.js';
import { makeBundle } from './bundle-fixture.js';

const BIN = fileURLToPath(new URL('../bin/chthonios-context.js', import.meta.url));
const cleanups = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()();
});

async function setup() {
  const fake = await startFakeServer();
  cleanups.push(() => fake.close());
  const b = makeBundle('0.1.0');
  cleanups.push(() => rmSync(b.bundleDir, { recursive: true, force: true }));
  return { fake, b };
}

const run = (args, bundleDir) => new Promise((resolve) => {
  const child = spawn(process.execPath, [BIN, ...args], { env: { ...process.env, CHTHONIOS_CONTEXT_BUNDLE: bundleDir } });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  child.stdin.end();
  child.on('close', (code) => resolve({ code, stdout, stderr }));
});

test('parseArgs defaults', () => {
  const o = parseArgs([]);
  assert.equal(o.command, null);
  assert.equal(o.server, 'http://localhost:8080/iac');
  assert.equal(o.eval, undefined);
  assert.deepEqual(o.headers, {});
});

test('parseArgs reads flags and splits headers at the first colon', () => {
  const o = parseArgs(['eval', 'full', '--server', 'http://x/iac', '--header', 'Authorization: Bearer a:b', '--header', 'X-A:1', '--yes', '--json']);
  assert.equal(o.command, 'eval');
  assert.equal(o.arg, 'full');
  assert.deepEqual(o.headers, { Authorization: 'Bearer a:b', 'X-A': '1' });
  assert.equal(o.yes, true);
  assert.equal(o.json, true);
});

test('--yes without a command is an error', async () => {
  const { b } = await setup();
  const r = await run(['--yes'], b.bundleDir);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /install.*upgrade.*uninstall.*verify.*status.*plan.*eval.*compose/s);
});

test('an unknown command and a bad --eval are usage errors', async () => {
  const { b } = await setup();
  assert.equal((await run(['frobnicate'], b.bundleDir)).code, 2);
  assert.equal((await run(['install', '--eval', 'maybe'], b.bundleDir)).code, 2);
  assert.equal((await run(['eval', 'maybe'], b.bundleDir)).code, 2);
});

test('--json prints only JSON on stdout', async () => {
  const { fake, b } = await setup();
  const r = await run(['status', '--json', '--server', fake.base], b.bundleDir);
  assert.equal(r.code, 0, r.stderr);
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.state, 'empty');
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.ok(r.stderr.includes(`@chthonios/context ${version} (bundle hash-0.1.0)`), r.stderr);
});

test('install, verify and uninstall run through the CLI with the command code as exit code', async () => {
  const { fake, b } = await setup();
  const on = ['--server', fake.base];
  assert.equal((await run(['install', ...on], b.bundleDir)).code, 0);
  assert.equal((await run(['verify', ...on], b.bundleDir)).code, 0);
  assert.equal((await run(['install', ...on], b.bundleDir)).code, 3);
  assert.equal((await run(['uninstall', ...on], b.bundleDir)).code, 2);
  assert.equal((await run(['uninstall', '--force', ...on], b.bundleDir)).code, 0);
  assert.equal((await run(['verify', ...on], b.bundleDir)).code, 7);
});

test('plan and eval take their argument', async () => {
  const { fake, b } = await setup();
  const on = ['--server', fake.base];
  const plan = await run(['plan', 'install', '--json', ...on], b.bundleDir);
  assert.equal(JSON.parse(plan.stdout).command, 'install');
  assert.equal((await run(['install', '--eval', 'standalone', ...on], b.bundleDir)).code, 0);
  const e = await run(['eval', 'none', '--json', ...on], b.bundleDir);
  assert.equal(JSON.parse(e.stdout).eval, 'none');
});

test('an unreachable server exits 1 naming the problem', async () => {
  const { b } = await setup();
  const r = await run(['status', '--server', 'http://127.0.0.1:1/iac'], b.bundleDir);
  assert.equal(r.code, 1);
  assert.match(r.stdout + r.stderr, /cannot reach/);
});

test('compose prints a parseable file and needs no server', async () => {
  const { b } = await setup();
  const r = await run(['compose', '--eval', '--port', '9000'], b.bundleDir);
  assert.equal(r.code, 0, r.stderr);
  const doc = parse(r.stdout);
  assert.equal(doc.services.eval.image, 'chthonios/context-eval:0.1.0');
  assert.equal(doc.services.chthonios.image, 'craigparra/chthonios:test');
  assert.deepEqual(doc.services.chthonios.ports, ['9000:8080']);
  const over = parse((await run(['compose', '--server-image', 'x/y:1'], b.bundleDir)).stdout);
  assert.equal(over.services.chthonios.image, 'x/y:1');
});

test('--help lists every command and --version prints the version', async () => {
  const { b } = await setup();
  const help = await run(['--help'], b.bundleDir);
  assert.equal(help.code, 0);
  for (const c of ['install', 'upgrade', 'uninstall', 'verify', 'status', 'plan', 'eval', 'compose']) assert.match(help.stdout, new RegExp(c));
  const v = await run(['--version'], b.bundleDir);
  assert.match(v.stdout.trim(), /^\d+\.\d+\.\d+/);
});

test('a missing bundle exits 1 with a hint', async () => {
  const r = await run(['status'], '/nonexistent/bundle');
  assert.equal(r.code, 1);
  assert.match(r.stderr, /bundle not found: run npm run bundle/);
});

test('a bare --eval on install is a usage error', async () => {
  const { fake, b } = await setup();
  for (const args of [['install', '--eval', '--yes'], ['upgrade', '--eval'], ['install', '--eval']]) {
    const r = await run([...args, '--server', fake.base], b.bundleDir);
    assert.equal(r.code, 2, args.join(' '));
  }
  assert.equal(fake.state.requests.length, 0, 'the server was never contacted');
});

test('compose --eval still includes eval', async () => {
  const { b } = await setup();
  const eval_ = async (...a) => parse((await run(['compose', ...a], b.bundleDir)).stdout).services.eval;
  assert.ok(await eval_('--eval'));
  assert.ok(await eval_('--eval', 'standalone'));
  assert.ok(await eval_('--eval', 'full'));
  assert.equal(await eval_('--eval', 'none'), undefined);
});
