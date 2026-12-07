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
// then the namespace. A namespace that no longer lists is already gone. A pass that changes nothing is an error.
export async function emptyNamespace(client, ns) {
  let previous = null;
  let lastFailure = '';
  for (;;) {
    let items;
    try {
      items = await client.listNamespace(ns, PAGE);
    } catch (e) {
      if (e.status === 404) return;
      throw e;
    }
    if (items.length === 0) break;
    const page = JSON.stringify(items.map((i) => [i.apiVersion, i.kind, i.name]));
    if (page === previous) {
      throw new Error(`emptying namespace ${ns}: a pass deleted nothing (${items[0].kind} ${items[0].name} remains)${lastFailure}`);
    }
    previous = page;
    const kinds = new Map(items.map((i) => [`${i.apiVersion}|${i.kind}`, i]));
    for (const { apiVersion, kind } of kinds.values()) {
      const code = await client.deleteCollection(ns, apiVersion, kind, PAGE);
      if (!ok2xx(code)) lastFailure = `; deleting ${kind} (${apiVersion}) answered ${code}`;
    }
  }
  const code = await client.deleteNamespace(ns);
  if (!ok2xx(code)) throw new Error(`deleting namespace ${ns} answered ${code}`);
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
