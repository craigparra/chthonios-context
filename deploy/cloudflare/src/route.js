// What the Worker decides about a request, apart from Cloudflare's own classes so that Node can test it.

const REQUIRED = ['CHTHONIOS_BASE_URL', 'CHTHONIOS_PASSPHRASE', 'CHTHONIOS_IAM_KEYS_PASSPHRASE',
  'CHTHONIOS_IAC_CLIENT_SECRET', 'CHTHONIOS_IAC_CLIENT_SECRET_HASH'];
const CREDENTIALS = ['authorization', 'x-chth-iam-authorization', 'x-chth-iam-passphrase', 'x-chth-iam-password',
  'x-chth-iam-token'];

const under = (path, root) => path === root || path.startsWith(root + '/');

/** Where a request goes. Anything unknown is looked up among the UI's files, which end in a 404. */
export function route(request) {
  const path = new URL(request.url).pathname;
  if (path === '/robots.txt') return 'robots';
  return under(path, '/iac') || under(path, '/iam') ? 'container' : 'assets';
}

/** Which limit covers a request. One that could be guessing a credential has the stricter one. */
export function limitFor(request) {
  const guess = CREDENTIALS.some(name => request.headers.has(name)) ||
    request.method === 'POST' && under(new URL(request.url).pathname, '/iam');
  return guess ? 'SIGN_IN' : 'READS';
}

/**
 * Whether a body is longer than any the server takes: its limit for an upload. The server refuses other bodies over 2 MB
 * itself.
 */
export function tooLong(request) {
  return Number(request.headers.get('Content-Length')) > 20_100_000;
}

/**
 * The request as the container gets it. A client such as curl asks before it sends a long body, and Cloudflare's container
 * class takes the "100 Continue" for the reply.
 */
export function forwarded(request) {
  const headers = new Headers(request.headers);
  headers.delete('Expect');
  return new Request(request, { headers });
}

/** The container's environment. It throws when a value is missing, so that a canary never starts half configured. */
export function settings(env) {
  const values = {};
  for (const name of REQUIRED) {
    if (!env[name]?.trim()) throw new Error(name + ' is not set');
    values[name] = env[name];
  }
  if (env.CHTHONIOS_WRITERS) values.CHTHONIOS_WRITERS = env.CHTHONIOS_WRITERS;
  return values;
}
