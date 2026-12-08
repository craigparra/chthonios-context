// An in-memory chthonios for unit tests. It implements the calls src/client.js makes, with the real
// server's behaviours: a kind's CRD must exist before an instance is applied (400 for the whole request),
// deleting a CRD keeps its instances, a namespace's contents list at /namespaces/<ns>/-/resources (GET
// /namespaces/<ns> is 405), deleting a namespace removes at most one page of contents, and a namespace holding
// an instance of a kind whose CRD is gone can no longer be listed or deleted (400).
import http from 'node:http';
import { parseAllDocuments } from 'yaml';
import { listPath } from '../src/kinds.js';

const IAC = 'iac.chthonios.org/v1';
const CLUSTER_KINDS = new Set(['CustomResourceDefinition', 'Namespace', 'ResourceSchema', 'ResourceIndexPolicy', 'ApiGroup']);
const PAGE = 1000;

const keyOf = (apiVersion, kind, ns, name) => [apiVersion, kind, ns, name.toLowerCase()].join('\u0000');

export async function startFakeServer({ maxDocumentSize = Infinity } = {}) {
  const resources = new Map(); // key -> resource
  const documents = new Map(); // "ns/filename" -> { contentType, body: Buffer }
  const requests = [];
  const failures = [];
  const deleteFailures = [];
  const events = []; // { op: 'create' | 'update' | 'delete', apiVersion, kind, namespace, name }
  const state = { resources, documents, requests, events };

  const put = (r) => {
    const ns = r.metadata.namespace ?? 'default';
    const had = resources.has(keyOf(r.apiVersion, r.kind, ns, r.metadata.name));
    events.push({ op: had ? 'update' : 'create', apiVersion: r.apiVersion, kind: r.kind, namespace: ns, name: r.metadata.name });
    resources.set(keyOf(r.apiVersion, r.kind, ns, r.metadata.name), { ...r, metadata: { ...r.metadata, namespace: ns } });
  };
  const remove = (r) => {
    events.push({ op: 'delete', apiVersion: r.apiVersion, kind: r.kind, namespace: r.metadata.namespace, name: r.metadata.name });
    resources.delete(keyOf(r.apiVersion, r.kind, r.metadata.namespace, r.metadata.name));
    if (r.kind === 'Document') documents.delete(`${r.metadata.namespace}/${r.metadata.name}`);
  };
  const inNamespace = (ns) => [...resources.values()].filter((r) => r.metadata.namespace === ns);
  put({ apiVersion: IAC, kind: 'ApiGroup', metadata: { name: 'iac.chthonios.org' } });
  put({ apiVersion: IAC, kind: 'Namespace', metadata: { name: 'iac-system' } });

  const sendJson = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const list = (res, items, q) => {
    const offset = Number(q.get('offset') ?? 0);
    const limit = Number(q.get('limit') ?? PAGE);
    sendJson(res, 200, { metadata: { count: items.length }, spec: { items: items.slice(offset, offset + limit) } });
  };
  const readBody = async (req) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    return Buffer.concat(chunks);
  };

  // Returns the status. Stores the documents only when `store` is true and the whole request is valid.
  function apply(text, store) {
    const docs = parseAllDocuments(text).map((d) => d.toJS()).filter(Boolean);
    const crds = new Set([...resources.values()]
      .filter((r) => r.kind === 'CustomResourceDefinition')
      .map((r) => `${r.spec.apiVersion}|${r.spec.kind}`));
    for (const d of docs) {
      if (!d.apiVersion?.startsWith('iac.') && !crds.has(`${d.apiVersion}|${d.kind}`)) return 400;
    }
    if (store) {
      for (const d of docs) {
        const cluster = d.apiVersion.startsWith('iac.') && CLUSTER_KINDS.has(d.kind);
        put({ ...d, metadata: { ...d.metadata, namespace: cluster ? 'default' : d.metadata.namespace } });
      }
    }
    return 200;
  }

  // A single-file multipart body: the part's filename and content type, and its bytes.
  function upload(buf, contentType, ns) {
    const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType ?? '');
    if (!boundary) return 400;
    const delim = Buffer.from(`--${boundary[1] ?? boundary[2]}`);
    const headEnd = buf.indexOf('\r\n\r\n', buf.indexOf(delim));
    const head = buf.subarray(buf.indexOf(delim) + delim.length, headEnd).toString('latin1');
    const end = buf.indexOf(Buffer.concat([Buffer.from('\r\n'), delim]), headEnd);
    const filename = /filename="([^"]*)"/.exec(head)?.[1];
    const type = /content-type:\s*([^\r\n]+)/i.exec(head)?.[1] ?? 'application/octet-stream';
    const content = buf.subarray(headEnd + 4, end);
    if (!filename) return 400;
    if (content.length > maxDocumentSize) return 413;
    documents.set(`${ns}/${filename}`, { contentType: type, body: content });
    put({ apiVersion: IAC, kind: 'Document', metadata: { name: filename, namespace: ns }, spec: { contentType: type } });
    return 200;
  }

  // iac kinds are built in; any other kind exists only while its CRD does. seg is a kind or a list path.
  const knownKind = (apiVersion, seg) => apiVersion.startsWith('iac.') || [...resources.values()].some((r) =>
    r.kind === 'CustomResourceDefinition' && r.spec.apiVersion === apiVersion
    && [r.spec.kind, listPath(apiVersion, r.spec.kind)].some((n) => n.toLowerCase() === seg.toLowerCase()));

  async function handle(req, res) {
    const url = new URL(req.url, 'http://fake');
    const q = url.searchParams;
    const parts = url.pathname.replace(/^\/iac\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    const apiVersion = q.get('apiVersion');
    const method = req.method;

    if (method === 'POST' && url.pathname === '/iac/resources') {
      const f = failures[0];
      const status = apply((await readBody(req)).toString('utf8'), !f || f.land);
      if (!f) return sendJson(res, status, {});
      if (--f.n === 0) failures.shift();
      return sendJson(res, f.status, {});
    }
    if (parts[0] === 'documents') {
      if (method === 'POST' && parts.length === 2) {
        return sendJson(res, upload(await readBody(req), req.headers['content-type'], parts[1]), {});
      }
      const doc = method === 'GET' && parts.length === 3 && documents.get(`${parts[1]}/${parts[2]}`);
      if (!doc) return sendJson(res, 404, {});
      res.writeHead(200, { 'Content-Type': doc.contentType });
      return res.end(doc.body);
    }
    if (parts[0] === 'namespaces') {
      const [, ns, seg, name] = parts;
      // A namespace holding an instance of a kind whose CRD is gone can't be listed or deleted (400).
      const orphan = () => inNamespace(ns).find((r) => !knownKind(r.apiVersion, r.kind));
      if ((parts.length === 2 && method === 'DELETE') || (parts.length === 4 && seg === '-' && name === 'resources')) {
        const o = orphan();
        if (o) return sendJson(res, 400, `Could not find Resource subclass or CRD for '${o.apiVersion}/${o.kind}'`);
      }
      if (parts.length === 4 && seg === '-' && name === 'resources' && method === 'GET') return list(res, inNamespace(ns), q);
      if (parts.length === 2 && method === 'GET') return sendJson(res, 405, { error: 'Method Not Allowed' });
      // Like the real server: one page of contents goes even when the Namespace is already gone (then 404).
      if (parts.length === 2 && method === 'DELETE') {
        const own = resources.get(keyOf(IAC, 'Namespace', 'default', ns));
        inNamespace(ns).slice(0, Number(q.get('limit') ?? PAGE)).forEach(remove);
        if (!own) return sendJson(res, 404, {});
        remove(own);
        return sendJson(res, 200, {});
      }
      if (parts.length >= 3 && !apiVersion) return sendJson(res, 400, { error: 'apiVersion is required' });
      if (parts.length >= 3 && !knownKind(apiVersion, seg)) return sendJson(res, 400, { error: 'unknown kind' });
      if (parts.length === 3) {
        const items = inNamespace(ns).filter((r) => r.apiVersion === apiVersion
          && listPath(r.apiVersion, r.kind).toLowerCase() === seg.toLowerCase());
        if (method === 'GET') return list(res, items, q);
        if (method === 'DELETE') {
          const doomed = items.slice(0, Number(q.get('limit') ?? PAGE));
          doomed.forEach(remove);
          return sendJson(res, 200, { metadata: { count: doomed.length } });
        }
      }
      if (parts.length === 4) {
        const found = inNamespace(ns).find((r) => r.apiVersion === apiVersion
          && r.kind.toLowerCase() === seg.toLowerCase() && r.metadata.name.toLowerCase() === name.toLowerCase());
        if (!found) return sendJson(res, 404, {});
        if (method === 'DELETE' && deleteFailures.length > 0) {
          const f = deleteFailures[0];
          if (--f.n === 0) deleteFailures.shift();
          return sendJson(res, f.status, {});
        }
        if (method === 'DELETE') remove(found);
        if (method === 'GET' || method === 'DELETE') return sendJson(res, 200, found);
      }
    }
    return sendJson(res, 404, {});
  }

  const server = http.createServer((req, res) => {
    requests.push({ method: req.method, url: req.url, headers: req.headers });
    handle(req, res).catch((e) => sendJson(res, 500, { error: String(e) }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    base: `http://127.0.0.1:${server.address().port}/iac`,
    state,
    // The next n applies answer `status`. With land: false their documents are not stored.
    failNext(n, status, { land = true } = {}) { failures.push({ n, status, land }); },
    // The next n deletes of an existing resource answer `status` and delete nothing.
    failDeleteNext(n, status) { deleteFailures.push({ n, status }); },
    // Drops the failures failNext and failDeleteNext queued and have not used.
    clearFailures() { failures.length = 0; deleteFailures.length = 0; },
    close: () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }),
  };
}
