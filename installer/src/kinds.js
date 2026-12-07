// Ports of plural() and list_path() in tools/apply.py.
export function plural(kind) {
  const k = kind.replace(/(?<!^)([A-Z])/g, '-$1').toLowerCase();
  if (k.endsWith('y') && !/(ay|ey|oy|uy)$/.test(k)) return `${k.slice(0, -1)}ies`;
  return /(s|x|ch|sh)$/.test(k) ? `${k}es` : `${k}s`;
}

// The path segment the service lists a kind under: /namespaces/<ns>/<listPath>?apiVersion=...
export function listPath(apiVersion, kind) {
  if (kind === 'Statement') return 'statements';
  if (apiVersion.startsWith('iac.')) return kind;
  return `${apiVersion.split('.')[0]}-${plural(kind)}`;
}
