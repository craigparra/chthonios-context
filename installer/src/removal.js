// Manifest diffs and deletes: what an upgrade removes, what uninstall empties, and emptying a namespace in pages.
const IAC = 'iac.chthonios.org/v1';
const PAGE = 500;
const ok2xx = (code) => code >= 200 && code < 300;

export const isNamespace = (e) => e.apiVersion === IAC && e.kind === 'Namespace';

// Resources by (apiVersion, kind, namespace, lower(name)); documents by (namespace, document).
export const idOf = (e) => JSON.stringify(e.document !== undefined
  ? ['document', e.namespace, e.document]
  : [e.apiVersion, e.kind, e.namespace ?? '', e.name.toLowerCase()]);

// The entries that are the pack's with this eval choice: the eval step's only when eval is wired.
export const counted = (entries, evalProfile) => entries.filter((e) => e.step !== 'eval' || evalProfile !== 'none');

export function minus(a, b) {
  const ids = new Set(b.map(idOf));
  return a.filter((e) => !ids.has(idOf(e)));
}

export function union(a, b) {
  const ids = new Set(a.map(idOf));
  return [...a, ...b.filter((e) => !ids.has(idOf(e)))];
}

// { step: { kind: n } }, documents counted as kind Document.
export function countBy(entries) {
  const out = {};
  for (const e of entries) {
    const kind = e.document !== undefined ? 'Document' : e.kind;
    out[e.step] ??= {};
    out[e.step][kind] = (out[e.step][kind] ?? 0) + 1;
  }
  return out;
}

// Deletes a namespace's contents a page per kind at a time (DELETE /namespaces/<ns> removes one page only),
// then the namespace. A namespace that no longer lists, or whose delete answers 404, is already gone. A pass that
// changes nothing is an error. Items `keep` accepts are left for the namespace delete to remove with the
// Namespace (their kind is deleted one item at a time instead of by collection). With `deleteNamespace: false` the
// namespace and the kept items stay.
export async function emptyNamespace(client, ns, keep = () => false, { deleteNamespace = true } = {}) {
  let previous = null;
  let lastFailure = '';
  const note = (code, what) => {
    if (!ok2xx(code) && code !== 404) lastFailure = `; deleting ${what} answered ${code}`;
  };
  for (;;) {
    let items;
    try {
      items = await client.listNamespace(ns, PAGE);
    } catch (e) {
      if (e.status === 404) return;
      throw e;
    }
    const kept = items.filter(keep);
    const rest = items.filter((i) => !keep(i));
    if (rest.length === 0) break;
    const page = JSON.stringify(rest.map((i) => [i.apiVersion, i.kind, i.name]));
    if (page === previous) {
      throw new Error(`emptying namespace ${ns}: a pass deleted nothing (${rest[0].kind} ${rest[0].name} remains)${lastFailure}`);
    }
    previous = page;
    const kinds = new Map(rest.map((i) => [`${i.apiVersion}|${i.kind}`, i]));
    for (const { apiVersion, kind } of kinds.values()) {
      if (kept.some((k) => k.apiVersion === apiVersion && k.kind === kind)) {
        for (const i of rest.filter((r) => r.apiVersion === apiVersion && r.kind === kind)) {
          note(await client.deleteResource(apiVersion, kind, ns, i.name), `${kind} ${i.name}`);
        }
      } else {
        note(await client.deleteCollection(ns, apiVersion, kind, PAGE), `${kind} (${apiVersion})`);
      }
    }
  }
  if (!deleteNamespace) return;
  const code = await client.deleteNamespace(ns);
  if (!ok2xx(code) && code !== 404) throw new Error(`deleting namespace ${ns} answered ${code}`);
}

// Packs up to 0.1.4 shipped a generated graph view in each namespace: the document index.html, its bibo Document
// `index-html` and the Statements about that. This finds the ones still in `namespaces`, whether or not a manifest
// lists them (tools/views.py could publish them outside the installer), as entries removeEntries takes.
const VIEW_FILE = 'index.html';
const VIEW_NAME = 'index-html';
export const isGraphView = ({ name }) => [VIEW_FILE, VIEW_NAME].includes(name.toLowerCase()) || name.toLowerCase().startsWith(`${VIEW_NAME}-`);
export async function findGraphViews(client, namespaces) {
  const BIBO = 'bibo.chthonios.org/v1';
  const CTX = 'context.chthonios.org/v1';
  const found = [];
  for (const namespace of namespaces) {
    for (const name of await client.listNames(namespace, CTX, 'Statement')) {
      if (name.startsWith(`${VIEW_NAME}-`)) found.push({ step: 'views', apiVersion: CTX, kind: 'Statement', namespace, name });
    }
    if (await client.exists(BIBO, 'Document', namespace, VIEW_NAME)) {
      found.push({ step: 'views', apiVersion: BIBO, kind: 'Document', namespace, name: VIEW_NAME });
    }
    if (await client.exists(IAC, 'Document', namespace, VIEW_FILE)) {
      found.push({ step: 'views-html', document: VIEW_FILE, namespace });
    }
  }
  return found;
}

const describe = (e) => (e.document !== undefined ? `document ${e.namespace}/${e.document}` : `${e.kind} ${e.namespace ?? ''}/${e.name}`);

// Deletes entries: whole namespaces first (emptied while their kinds still exist, since a CRD's instances are
// unreadable once it is gone), then the rest in reverse step order, skipping what was inside those namespaces.
// A 404 counts as deleted. Returns the errors; a namespace that fails stops before anything else is deleted.
export async function removeEntries(client, entries, steps) {
  const order = new Map(steps.map((s, i) => [s.id, i]));
  const rank = (e) => order.get(e.step) ?? steps.length;
  const sorted = [...entries].sort((a, b) => rank(b) - rank(a));
  const namespaces = sorted.filter(isNamespace);
  const gone = new Set(namespaces.map((e) => e.name.toLowerCase()));
  const errors = [];
  for (const e of namespaces) {
    try {
      await emptyNamespace(client, e.name);
    } catch (err) {
      errors.push({ entry: e, message: err.message });
      return errors;
    }
  }
  for (const e of sorted) {
    if (isNamespace(e) || (e.namespace && gone.has(e.namespace.toLowerCase()))) continue;
    try {
      const code = e.document !== undefined
        ? await client.deleteDocument(e.namespace, e.document)
        : await client.deleteResource(e.apiVersion, e.kind, e.namespace, e.name);
      if (!ok2xx(code) && code !== 404) errors.push({ entry: e, status: code, message: `deleting ${describe(e)} answered ${code}` });
    } catch (err) {
      errors.push({ entry: e, message: `deleting ${describe(e)}: ${err.message}` });
    }
  }
  return errors;
}
