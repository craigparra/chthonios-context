// Server state: the canary CRD and the installed-manifest document are the only record of an install.
const NAMESPACE = 'context';
export const FILENAME = 'installed-manifest.json';
const STATES = new Set(['installing', 'installed']);

async function readInstalled(client) {
  const text = await client.getDocument(NAMESPACE, FILENAME);
  if (text === null) return null;
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch {
    throw new Error(`${NAMESPACE}/${FILENAME} on the server is not valid JSON`);
  }
  if (!STATES.has(manifest?.state)) {
    throw new Error(`${NAMESPACE}/${FILENAME} has unknown state "${manifest?.state}"`);
  }
  return manifest;
}

export async function readState(client, canary) {
  const installed = await readInstalled(client);
  if (installed?.state === 'installing') return { kind: 'resumable', installed };
  const present = await client.exists(canary.apiVersion, canary.kind, null, canary.name);
  if (!installed) return { kind: present ? 'foreign' : 'empty' };
  return { kind: present ? 'installed' : 'broken', installed };
}

export async function writeInstalled(client, manifest) {
  const status = await client.upload(NAMESPACE, FILENAME, 'application/json', JSON.stringify(manifest));
  if (status < 200 || status >= 300) throw new Error(`writing ${NAMESPACE}/${FILENAME} answered ${status}`);
}

export async function deleteInstalled(client) {
  const status = await client.deleteDocument(NAMESPACE, FILENAME);
  if ((status < 200 || status >= 300) && status !== 404) {
    throw new Error(`deleting ${NAMESPACE}/${FILENAME} answered ${status}`);
  }
}

export function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}
