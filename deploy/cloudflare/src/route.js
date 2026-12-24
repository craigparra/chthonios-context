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

/**
 * Which limit covers a request. One that could be guessing a credential has the stricter one, and so has one with a body,
 * which holds one of the server's threads for as long as the caller takes to send it.
 */
export function limitFor(request) {
  const strict = CREDENTIALS.some(name => request.headers.has(name)) ||
    request.body || !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
  return strict ? 'SIGN_IN' : 'READS';
}

/** Who a limit counts. A visitor with IPv6 has a whole network of addresses, which its first four groups name. */
export function visitor(request) {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const groups = head ? head.split(':') : [];
  if (tail !== undefined) {
    const last = tail ? tail.split(':') : [];
    while (groups.length + last.length < 8) groups.push('0');
    groups.push(...last);
  }
  return groups.slice(0, 4).map(group => parseInt(group, 16).toString(16)).join(':');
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
 * class takes the "100 Continue" for the reply. That class would also let a caller choose the port.
 */
export function forwarded(request) {
  const headers = new Headers(request.headers);
  headers.delete('Expect');
  headers.delete('cf-container-target-port');
  return new Request(request, { headers });
}

/** Whether Cloudflare's container class failed to reach the server, rather than the server answering with a fault. */
export async function unavailable(response) {
  return response.status === 500 && /^(Error proxying request to|Failed to start) container|^Container suddenly disconnected/
    .test(await response.clone().text());
}

/** A digest of the container's environment, which tells whether a running server has the current secrets. */
export async function digest(values) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(values)));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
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
