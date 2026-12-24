import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forwarded, limitFor, route, settings, tooLong } from '../src/route.js';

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
