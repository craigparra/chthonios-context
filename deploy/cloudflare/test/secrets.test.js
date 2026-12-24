import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const script = new URL('../secrets.sh', import.meta.url).pathname;

test('makes the secrets once, for the owner only, and prints none', t => {
  const home = mkdtempSync(join(tmpdir(), 'canary-'));
  t.after(() => rmSync(home, { recursive: true }));
  const run = (...args) => spawnSync(script, args, { env: { ...process.env, HOME: home }, encoding: 'utf8' });
  const file = join(home, '.local/share/chth-canary/secrets.json');
  const read = () => JSON.parse(readFileSync(file, 'utf8'));

  const first = run();
  assert.equal(first.status, 0, first.stderr);
  const made = read();
  assert.deepEqual(Object.keys(made).sort(), ['CHTHONIOS_IAC_CLIENT_SECRET', 'CHTHONIOS_IAC_CLIENT_SECRET_HASH',
    'CHTHONIOS_IAM_KEYS_PASSPHRASE', 'CHTHONIOS_PASSPHRASE']);
  assert.match(made.CHTHONIOS_PASSPHRASE, /^[0-9a-f]{48}$/);
  assert.match(made.CHTHONIOS_IAC_CLIENT_SECRET_HASH, /^\{bcrypt\}\$2y\$\d\d\$[./A-Za-z0-9]{53}$/);
  assert.equal(new Set(Object.values(made)).size, 4);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  for (const value of Object.values(made)) assert.ok(!(first.stdout + first.stderr).includes(value));
  // The hash is of the secret beside it.
  const htpasswd = join(home, 'check');
  execFileSync('sh', ['-c', `printf 'x:%s\\n' "$HASH" > "$FILE"`],
    { env: { ...process.env, HASH: made.CHTHONIOS_IAC_CLIENT_SECRET_HASH.slice(8), FILE: htpasswd } });
  assert.equal(spawnSync('htpasswd', ['-vi', htpasswd, 'x'], { input: made.CHTHONIOS_IAC_CLIENT_SECRET }).status, 0);

  assert.notEqual(run().status, 0);
  assert.deepEqual(read(), made);
  assert.equal(run('--replace').status, 0);
  assert.notEqual(read().CHTHONIOS_PASSPHRASE, made.CHTHONIOS_PASSPHRASE);
  assert.notEqual(run('--other').status, 0);
});
