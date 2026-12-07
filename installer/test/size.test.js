import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { requiredDocumentSize } from '../src/state.js';

test('requiredDocumentSize covers the largest bundle document and the installed manifest, with a floor', () => {
  const dir = mkdtempSync(join(tmpdir(), 'size-'));
  writeFileSync(join(dir, 'big.html'), Buffer.alloc(3000000));
  const plan = { steps: [{ type: 'upload', documents: [{ file: 'big.html' }] }, { type: 'apply' }] };
  const small = { entries: [] };
  assert.ok(requiredDocumentSize({ bundleDir: dir, plan, manifest: small }) >= 3000000);
  assert.ok(requiredDocumentSize({ bundleDir: dir, plan, manifest: small }) < 3500000, 'a little headroom');
  assert.equal(requiredDocumentSize({ bundleDir: dir, plan: { steps: [] }, manifest: small }), 1024 * 1024, 'the floor');
  const entries = Array.from({ length: 20000 }, (_, i) => ({ step: 's', apiVersion: 'a/v1', kind: 'K', namespace: 'n', name: `name-${i}` }));
  const size = requiredDocumentSize({ bundleDir: dir, plan: { steps: [] }, manifest: { entries } });
  assert.ok(size >= Buffer.byteLength(JSON.stringify({ entries })));
});
