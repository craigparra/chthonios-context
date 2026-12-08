// REST client for the chthonios service. Only apply, probe and the listings reason about responses;
// the rest return HTTP statuses so callers decide what a failure means.
import { stringify } from 'yaml';
import { listPath } from './kinds.js';

const IAC = 'iac.chthonios.org/v1';
const PROBE_FILE = 'chthonios-context-probe.txt';
const SIZE_PROPERTY = 'chthonios.service.iac.document.stores.default.max.size';

export function createClient({ base, headers = {}, timeoutMs = 180000 }) {
  const root = base.replace(/\/+$/, '');
  const enc = encodeURIComponent;
  const nsOf = (namespace) => enc(namespace ?? 'default');
  const resourcePath = (apiVersion, kind, namespace, name) =>
    `/namespaces/${nsOf(namespace)}/${enc(kind)}/${enc(name)}?apiVersion=${enc(apiVersion)}`;

  const request = (path, init = {}) => fetch(`${root}${path}`, {
    ...init,
    headers: { ...headers, ...init.headers },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const status = async (path, init) => {
    const res = await request(path, init);
    await res.arrayBuffer();
    return res.status;
  };
  const listJson = async (path) => {
    const res = await request(path);
    if (!res.ok) throw Object.assign(new Error(`GET ${path} answered ${res.status}`), { status: res.status });
    return (await res.json()).spec.items;
  };

  const client = {
    apply: (docs) => status('/resources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/yaml' },
      body: docs.map((d) => stringify(d)).join('---\n'),
    }),

    async listNames(namespace, apiVersion, kind) {
      const names = new Set();
      for (let offset = 0; ; offset += 1000) {
        const items = await listJson(
          `/namespaces/${nsOf(namespace)}/${listPath(apiVersion, kind)}?apiVersion=${enc(apiVersion)}&limit=1000&offset=${offset}`);
        for (const i of items) names.add(i.metadata.name.toLowerCase());
        if (items.length < 1000) return names;
      }
    },

    async exists(apiVersion, kind, namespace, name) {
      return (await status(resourcePath(apiVersion, kind, namespace, name))) === 200;
    },

    deleteResource: (apiVersion, kind, namespace, name) =>
      status(resourcePath(apiVersion, kind, namespace, name), { method: 'DELETE' }),

    // Everything in a namespace, of any kind (GET /namespaces/<ns> itself is 405). A namespace that doesn't
    // exist lists empty.
    async listNamespace(namespace, limit) {
      const items = await listJson(`/namespaces/${nsOf(namespace)}/-/resources?limit=${limit}`);
      return items.map((i) => ({ apiVersion: i.apiVersion, kind: i.kind, name: i.metadata.name }));
    },

    deleteCollection: (namespace, apiVersion, kind, limit) => status(
      `/namespaces/${nsOf(namespace)}/${listPath(apiVersion, kind)}?apiVersion=${enc(apiVersion)}&limit=${limit}`,
      { method: 'DELETE' }),

    deleteNamespace: (namespace) => status(`/namespaces/${nsOf(namespace)}`, { method: 'DELETE' }),

    upload(namespace, filename, contentType, body) {
      const form = new FormData();
      form.append('document', new Blob([body], { type: contentType }), filename);
      return status(`/documents/${nsOf(namespace)}`, { method: 'POST', body: form });
    },

    async getDocument(namespace, filename) {
      const res = await request(`/documents/${nsOf(namespace)}/${enc(filename)}`);
      if (res.status === 404) {
        await res.arrayBuffer();
        return null;
      }
      if (!res.ok) throw new Error(`GET document ${namespace}/${filename} answered ${res.status}`);
      return res.text();
    },

    deleteDocument: (namespace, filename) => client.deleteResource(IAC, 'Document', namespace, filename),

    // Reachability, and that it's chthonios. With `write`, also uploads and deletes a scratch document of `size`
    // bytes, to learn the document limit; only commands that write the server pass it.
    async probe({ write = false, size = 1024 * 1024 } = {}) {
      let res;
      try {
        res = await request(`/namespaces/default/ApiGroup/iac.chthonios.org?apiVersion=${enc(IAC)}`);
      } catch (e) {
        return { ok: false, reason: `cannot reach ${root}: ${e.cause?.code ?? e.message}` };
      }
      let group = null;
      try {
        group = res.ok ? await res.json() : null;
      } catch { /* not JSON */ }
      if (group?.metadata?.name?.toLowerCase() !== 'iac.chthonios.org') {
        return { ok: false, reason: `${root} is not a chthonios server (answered ${res.status} for the iac ApiGroup)` };
      }
      if (!write) return { ok: true };
      const code = await client.upload('iac-system', PROBE_FILE, 'text/plain', Buffer.alloc(size, 'x'));
      if (code < 200 || code >= 300) {
        return {
          ok: false,
          reason: `the server refused a ${size.toLocaleString('en-US')}-byte document (HTTP ${code}); raise ${SIZE_PROPERTY} to at least ${size.toLocaleString('en-US')} (about 20,000,000 is comfortable)`,
        };
      }
      await client.deleteDocument('iac-system', PROBE_FILE);
      return { ok: true };
    },
  };
  return client;
}
