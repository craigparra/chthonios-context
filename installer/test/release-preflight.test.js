import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('release checks the repository Python environment before modifying installer files', t => {
  const root = mkdtempSync(join(tmpdir(), 'context-release-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const scripts = join(root, 'installer', 'scripts');
  mkdirSync(scripts, { recursive: true });
  const script = readFileSync(new URL('../scripts/release.sh', import.meta.url), 'utf8');
  // Run only the read-only setup against an empty checkout.
  const end = script.indexOf('cd "$installer"');
  assert.ok(end > 0 && end < script.indexOf('npm version'));
  const result = spawnSync('sh', ['-c', script.slice(0, end), join(scripts, 'release.sh'), '0.1.0'],
    { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /\.venv\/bin\/python/);
});
