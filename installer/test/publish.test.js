// publish.sh against a stand-in npm that records its calls and keeps the tags in files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../scripts/publish.sh', import.meta.url));
const NPM = `#!/bin/sh
echo "$*" >> "$FAKE/calls"
case $1 in
  whoami) echo someone ;;
  publish) echo 0.9.0 > "$FAKE/next" ;;
  dist-tag) [ -z "\${FAIL_TAG:-}" ] || exit 1; echo 0.9.0 > "$FAKE/latest" ;;
  view) cat "$FAKE/\${2##*@}" ;;
esac
`;

function run(t, action, { tags = {}, env = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ctx-publish-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, 'bin');
  const pkg = join(dir, 'installer');
  mkdirSync(bin);
  mkdirSync(join(pkg, 'scripts'), { recursive: true });
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@chthonios/context', version: '0.9.0' }));
  writeFileSync(join(pkg, 'scripts', 'check-bundle.js'), '');
  writeFileSync(join(bin, 'npm'), NPM, { mode: 0o755 });
  writeFileSync(join(bin, 'sleep'), '#!/bin/sh\n', { mode: 0o755 });
  for (const tag of ['next', 'latest']) writeFileSync(join(dir, tag), `${tags[tag] ?? '0.8.0'}\n`);
  const result = spawnSync('sh', [SCRIPT, action, pkg], {
    encoding: 'utf8',
    env: { ...process.env, ...env, FAKE: dir, PATH: `${bin}${delimiter}${process.env.PATH}` },
  });
  const log = join(dir, 'calls');
  const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [];
  return { ...result, changes: calls.filter((c) => /^(publish|dist-tag)/.test(c)) };
}

test('publish puts the version under next, then points latest at it', (t) => {
  const r = run(t, 'publish');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.changes.length, 2);
  assert.match(r.changes[0], /^publish .*--tag next$/);
  assert.match(r.changes[1], /^dist-tag add @chthonios\/context@0\.9\.0 latest /);
  assert.match(r.stdout, /next and latest resolve to 0\.9\.0/);
});

test('publish says how to finish when latest does not move', (t) => {
  const r = run(t, 'publish', { env: { FAIL_TAG: '1' } });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Do not publish again/);
  assert.match(r.stderr, /npm dist-tag add @chthonios\/context@0\.9\.0 latest/);
});

test('verify needs both tags and changes nothing', (t) => {
  const behind = run(t, 'verify', { tags: { next: '0.9.0' } });
  assert.equal(behind.status, 1);
  assert.match(behind.stderr, /latest: 0\.8\.0/);
  const both = run(t, 'verify', { tags: { next: '0.9.0', latest: '0.9.0' } });
  assert.equal(both.status, 0, both.stderr);
  assert.deepEqual([...behind.changes, ...both.changes], []);
});
