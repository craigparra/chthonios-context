import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { digest, forwarded, limitFor, route, settings, tooLong, unavailable, visitor } from '../src/route.js';

const at = (path, options) => new Request('https://canary.test' + path, options);

test('only IAC and IAM reach the container', () => {
  for (const path of ['/iac', '/iac/', '/iac/kinds/Namespace?limit=1', '/iam/realms/default/x']) {
    assert.equal(route(at(path)), 'container', path);
  }
  assert.equal(route(at('/robots.txt')), 'robots');
  for (const path of ['/', '/js/main.js', '/iacx', '//iac', '/IAC', '/%69ac', '/cache/x', '/actuator/health',
    '/iac/../cache/x', '/iac/%2e%2e/cache/x', '/x?y=/iac/']) {
    assert.equal(route(at(path)), 'assets', path);
  }
});

test('a request that offers a credential has the stricter limit', () => {
  for (const name of ['Authorization', 'X-Chth-Iam-Passphrase', 'x-chth-iam-token', 'x-chth-iam-authorization']) {
    assert.equal(limitFor(at('/iac/kinds/Namespace', { headers: { [name]: '' } })), 'SIGN_IN', name);
  }
  assert.equal(limitFor(at('/iam/realms/default/oauth2/token', { method: 'POST' })), 'SIGN_IN');
  assert.equal(limitFor(at('/iac/kinds/Namespace')), 'READS');
  // A slow body holds one of the server's threads, whoever sends it.
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal(limitFor(at('/iac/resources', { method })), 'SIGN_IN', method);
  for (const method of ['HEAD', 'OPTIONS']) assert.equal(limitFor(at('/iac/resources', { method })), 'READS', method);
  assert.equal(limitFor(at('/iam/realms/default/.well-known/openid-configuration')), 'READS');
});

test('a body that no upload may have is refused here', () => {
  const sized = length => at('/iac/x', { method: 'POST', headers: { 'Content-Length': length } });
  assert.equal(tooLong(sized('20100000')), false);
  assert.equal(tooLong(sized('20100001')), true);
  assert.equal(tooLong(at('/iac/x')), false);
});

test('the container is never asked whether to continue, because its answer would be taken for the reply', async () => {
  const sent = forwarded(at('/iac/x', { method: 'POST', body: 'hello', headers: { Expect: '100-continue', Accept: 'text/plain' } }));
  assert.equal(sent.headers.has('Expect'), false);
  assert.equal(sent.headers.get('Accept'), 'text/plain');
  assert.equal(sent.method, 'POST');
  assert.equal(await sent.text(), 'hello');
});

test('the container starts only with every secret', () => {
  const env = { CHTHONIOS_BASE_URL: 'u', CHTHONIOS_PASSPHRASE: 'a', CHTHONIOS_IAM_KEYS_PASSPHRASE: 'b',
    CHTHONIOS_IAC_CLIENT_SECRET: 'c', CHTHONIOS_IAC_CLIENT_SECRET_HASH: 'd' };
  assert.deepEqual(settings({ ...env, ASSETS: {}, OTHER: 'x' }), env);
  assert.deepEqual(settings({ ...env, CHTHONIOS_WRITERS: 'ann' }), { ...env, CHTHONIOS_WRITERS: 'ann' });
  for (const name of Object.keys(env)) {
    assert.throws(() => settings({ ...env, [name]: ' ' }), new RegExp(name + ' is not set'));
    assert.throws(() => settings({ ...env, [name]: undefined }), new RegExp(name + ' is not set'));
  }
});

test('a caller does not choose the container port', () => {
  assert.equal(forwarded(at('/iac/x', { headers: { 'cf-container-target-port': '9091' } })).headers.has('cf-container-target-port'), false);
});

test('a visitor is an IPv4 address, or the network of an IPv6 one', () => {
  const from = ip => visitor(at('/iac', { headers: ip ? { 'CF-Connecting-IP': ip } : {} }));
  assert.equal(from('203.0.113.7'), '203.0.113.7');
  assert.equal(from('2001:db8:1:2:3:4:5:6'), '2001:db8:1:2');
  assert.equal(from('2001:0DB8:1:2::9'), '2001:db8:1:2');
  assert.equal(from('2001:db8::9'), '2001:db8:0:0');
  assert.equal(from('::1'), '0:0:0:0');
  assert.equal(from(), 'unknown');
});

test("the container class's own failures are told apart from the server's answers", async () => {
  for (const text of ['Error proxying request to container: x', 'Container suddenly disconnected, try again', 'Failed to start container: x']) {
    assert.equal(await unavailable(new Response(text, { status: 500 })), true, text);
  }
  const fault = new Response('Internal error. Quote this ID', { status: 500 });
  assert.equal(await unavailable(fault), false);
  assert.equal(await fault.text(), 'Internal error. Quote this ID');
  assert.equal(await unavailable(new Response('Error proxying request to container', { status: 200 })), false);
});

test('changed settings have another digest', async () => {
  assert.equal(await digest({ a: '1', b: '2' }), await digest({ a: '1', b: '2' }));
  assert.notEqual(await digest({ a: '1', b: '2' }), await digest({ a: '1', b: '3' }));
});

test("Cloudflare's request log is off, because it would keep the passphrase header", () => {
  const text = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.equal(JSON.parse(text).observability.logs?.invocation_logs, false);
});
