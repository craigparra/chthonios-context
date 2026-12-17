// The adapter supplies authorised observations and independent historical records.
import { key } from './memory-profile.js';

const CTX = 'context.chthonios.org/v1';
const PROV = 'prov.chthonios.org/v1';
const OWL = 'owl.chthonios.org/v1';

const resourceKey = ({ apiVersion, kind, metadata: { namespace, name } }) =>
  key({ apiVersion, kind, namespace, name });
const term = (kind, name) => key({ apiVersion: OWL, namespace: 'context', kind, name });
const isLink = (doc) => doc.apiVersion === CTX && doc.kind === 'Statement';
const isEntity = (ref) => ref?.apiVersion === PROV && ref.kind === 'Entity';

function refKey(ref) {
  if (!ref || typeof ref !== 'object') return undefined;
  try {
    return key(ref);
  } catch (error) {
    if (error.code !== 'ERR_ASSERTION') throw error;
    return undefined;
  }
}

function parentMatches(doc, graph) {
  const parent = doc.metadata.annotations?.['iac.chthonios.org/parent-resource'];
  return typeof parent === 'string' && parent.replace(/[^/]+$/, (name) => name.toLowerCase()) === graph;
}

function stringLiteral(object) {
  if (typeof object === 'string' && object.length) return object;
  if (object?.datatype === 'xsd:string' && typeof object.value === 'string' && object.value.length) {
    return object.value;
  }
}

export function checkPin(view, link, side) {
  if (!isLink(link) || !['subject', 'object'].includes(side)) return 'violated';
  const graph = refKey(link.spec.context);
  const endpoint = refKey(link.spec[side]);
  if (!endpoint || !graph || !isEntity(link.spec.context) || !parentMatches(link, graph)) return 'violated';

  const results = new Set();
  const complete = (lookup) => view.coverage.get(lookup) === 'complete';
  const missing = (lookup) => results.add(complete(lookup) ? 'violated' : 'indeterminate');
  function resolve(docs, lookup) {
    const count = docs.filter((doc) => resourceKey(doc) === lookup).length;
    if (count > 1) results.add('violated');
    else if (count === 0) missing(lookup);
    else if (!complete(lookup)) results.add('indeterminate');
  }
  function one(subject, predicate) {
    resolve(view.terms, predicate);
    const lookup = JSON.stringify([graph, subject, predicate]);
    const links = view.docs.filter((doc) => isLink(doc) && refKey(doc.spec.context) === graph &&
      refKey(doc.spec.subject) === subject && refKey(doc.spec.predicate) === predicate);
    if (links.length > 1 || links.some((doc) => !parentMatches(doc, graph) || doc.spec.object === undefined)) {
      results.add('violated');
    }
    if (links.length === 0) missing(lookup);
    else if (!complete(lookup)) results.add('indeterminate');
    return links[0]?.spec.object;
  }

  resolve(view.docs, graph);
  // An endorsed classification can bind a vocabulary term. Resolve it in
  // the same disjoint data and term sets as the graph profile reader.
  resolve([...view.docs, ...view.terms], endpoint);
  const predicate = refKey(link.spec.predicate);
  if (predicate) resolve(view.terms, predicate);
  else results.add('violated');
  const owner = view.owners.get(graph);
  if (!owner) missing(graph);
  else resolve(view.docs, key(owner));

  const id = resourceKey(link);
  const cutoff = Date.parse(view.cutoff);
  const history = view.bindings.filter((binding) => key(binding.link) === id && binding.side === side);
  const atCutoff = history.filter((binding) => Date.parse(binding.recordedAt) <= cutoff);
  const versions = new Set(atCutoff.map(({ endpoint, issuer, identity, revision }) =>
    JSON.stringify([key(endpoint), issuer, identity, revision])));
  if (versions.size > 1) results.add('violated');
  if (!Number.isFinite(cutoff) || history.some((binding) => !Number.isFinite(Date.parse(binding.recordedAt)))) {
    results.add('violated');
  } else if (atCutoff.length === 0) {
    missing(endpoint);
  } else {
    if (!complete(endpoint)) results.add('indeterminate');
    if (atCutoff.some((binding) => key(binding.endpoint) !== endpoint)) results.add('violated');
  }

  const pin = one(id, term('ObjectProperty', side + 'Revision'));
  if (pin !== undefined) {
    const revision = refKey(pin);
    if (!revision || !isEntity(pin)) {
      results.add('violated');
    } else {
      resolve(view.docs, revision);
      const original = one(revision, term('ObjectProperty', 'revisionOf'));
      if (original !== undefined && refKey(original) !== endpoint) results.add('violated');
      for (const [name, field] of [['issuingContext', 'issuer'], ['resourceIdentity', 'identity'],
        ['resourceRevision', 'revision']]) {
        const object = one(revision, term('DatatypeProperty', name));
        if (object === undefined) continue;
        const value = stringLiteral(object);
        if (!value || atCutoff.some((binding) => binding[field] !== value)) results.add('violated');
      }
    }
  }
  if (results.has('violated')) return 'violated';
  if (results.has('indeterminate')) return 'indeterminate';
  return 'satisfied';
}
