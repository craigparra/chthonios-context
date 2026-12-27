import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { composeFile } from '../src/compose.js';
import { offerFor } from '../src/wizard.js';

const base = { serverImage: 'chthonios/chthonios:unstable', evalImage: 'chthonios/context-eval:0.1.0', port: 9090 };

test('compose without eval has one service', () => {
  const doc = parse(composeFile({ ...base, eval: false }));
  assert.deepEqual(Object.keys(doc.services), ['chthonios']);
  assert.equal(doc.services.chthonios.image, base.serverImage);
  assert.deepEqual(doc.services.chthonios.ports, ['9090:8080']);
  assert.equal(doc.services.chthonios.environment.CHTHONIOS_SERVICE_IAC_DOCUMENT_STORES_DEFAULT_MAX_SIZE, '20000000');
  assert.equal(doc.services.chthonios.environment.JAVA_OPTS, '-Xmx1g');
  assert.equal(doc.services.chthonios.environment.SPRING_PROFILES_ACTIVE, 'standalone');
  assert.ok('context' in doc.networks);
});

test('compose --eval publishes no eval port', () => {
  const doc = parse(composeFile({ ...base, eval: true }));
  assert.equal(doc.services.eval.ports, undefined);
  assert.equal(doc.services.eval.image, 'chthonios/context-eval:0.1.0');
  assert.equal(doc.services.eval.environment.CHTHONIOS_BASE, 'http://chthonios:8080/iac');
  assert.equal(doc.services.eval.restart, 'unless-stopped');
  assert.equal(doc.services.eval.stop_grace_period, '60s');
  assert.deepEqual(doc.services.eval.networks, ['context']);
});

test('the wizard offers only what each state allows', () => {
  const at = (version) => ({ kind: 'installed', installed: { version } });
  assert.equal(offerFor({ kind: 'empty' }, '0.2.0').action, 'install');
  assert.equal(offerFor({ kind: 'resumable', installed: {} }, '0.2.0').action, 'install');
  assert.match(offerFor({ kind: 'resumable', installed: {} }, '0.2.0').message, /resume/);
  const resumableAt = (v) => ({ kind: 'resumable', installed: { version: v } });
  assert.equal(offerFor(resumableAt('0.2.0'), '0.2.0').action, 'install');
  assert.equal(offerFor(resumableAt('0.1.0'), '0.2.0').action, 'install');
  assert.deepEqual([offerFor(resumableAt('0.3.0'), '0.2.0').action, offerFor(resumableAt('0.3.0'), '0.2.0').code], ['none', 6]);
  assert.match(offerFor(resumableAt('0.3.0'), '0.2.0').message, /0\.3\.0/);
  assert.equal(offerFor(at('0.1.0'), '0.2.0').action, 'upgrade');
  assert.deepEqual([offerFor(at('0.2.0'), '0.2.0').action, offerFor(at('0.2.0'), '0.2.0').code], ['none', 0]);
  assert.deepEqual([offerFor(at('0.3.0'), '0.2.0').action, offerFor(at('0.3.0'), '0.2.0').code], ['none', 6]);
  assert.deepEqual([offerFor({ kind: 'foreign' }, '0.2.0').action, offerFor({ kind: 'foreign' }, '0.2.0').code], ['none', 4]);
  const broken = offerFor({ kind: 'broken', installed: {} }, '0.2.0');
  assert.deepEqual([broken.action, broken.code], ['none', 5]);
  assert.match(broken.message, /uninstall --force/);
});
