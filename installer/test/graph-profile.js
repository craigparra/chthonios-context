// Offline reader for validated v1 profiles and authorised snapshots.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { key } from './memory-profile.js';
import { checkPin } from './revision.js';

const root = new URL('../../', import.meta.url);
export function readProfile(name) {
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw new Error('expected a profile stem');
  const source = readFileSync(new URL('profiles/v1/' + name + '.yaml', root), 'utf8');
  execFileSync('.venv/bin/python', ['-I', 'tools/validate-profiles.py', '-'], { cwd: root, input: source });
  return parse(source);
}

const skos = 'skos.chthonios.org/v1';
const status = { apiVersion: 'owl.chthonios.org/v1', namespace: 'context', kind: 'ObjectProperty', name: 'status' };
const lifecycle = { apiVersion: skos, namespace: 'context', kind: 'ConceptScheme', name: 'StatementStatus' };
const metadata = new Set([key(status),
  ...['objectRevision', 'subjectRevision', 'revisionOf'].map(name => key({ ...status, name })),
  ...['issuingContext', 'resourceIdentity', 'resourceRevision'].map(name =>
    key({ ...status, kind: 'DatatypeProperty', name }))]);
const ref = ({ apiVersion, kind, metadata: { namespace, name } }) => ({ apiVersion, kind, namespace, name });
const matches = (value, type) => value?.apiVersion === type.apiVersion && value.kind === type.kind;
const isConcept = value => matches(value, { apiVersion: skos, kind: 'Concept' });
const isStatement = value => matches(value, { apiVersion: 'context.chthonios.org/v1', kind: 'Statement' });

// These kinds keep references in named Statements. Older vocabularies
// retain their own field placement, including inline classifications.
const governed = new Map([
  ['claim.chthonios.org/v1', ['Claim', 'Promotion']],
  ['lesson.chthonios.org/v1', ['Lesson', 'LessonRevision', 'Contribution', 'Adoption', 'AccountOfUse']],
]);

function id(value) {
  try {
    return key(value);
  } catch (error) {
    if (error.code !== 'ERR_ASSERTION') throw error;
  }
}

export function evaluate(profile, subjectRef, view) {
  const issues = [];
  const subject = key(subjectRef);
  function issue(rule, evidence, result = 'violated', who = subject) {
    if (result !== 'satisfied') issues.push({ rule, subject: who, evidence, result });
  }
  const complete = lookup => view.coverage.get(lookup) === 'complete';
  function resolve(index, value, rule) {
    const lookup = id(value);
    if (!lookup) return issue(rule, 'invalid reference');
    const doc = index.get(lookup);
    if (doc && governed.get(doc.apiVersion)?.includes(doc.kind)) {
      for (const group of ['claim', 'lesson', 'prov']) {
        for (const [field, values] of Object.entries(doc.spec?.[group] ?? {})) {
          const property = { ...status, namespace: group, name: field };
          if (terms.has(key(property)) || [values].flat().some(v => v?.kind && v.name)) {
            issue('inline', group + '.' + field, 'violated', lookup);
          }
        }
      }
    }
    if (!complete(lookup)) issue(rule, lookup, 'indeterminate');
    else if (!doc) issue(rule, lookup);
    return doc;
  }

  const docs = new Map();
  const terms = new Map();
  for (const [index, records] of [[docs, view.docs], [terms, view.terms]]) {
    for (const doc of records) {
      const lookup = key(ref(doc));
      if (docs.has(lookup) || terms.has(lookup)) issue('collision', lookup);
      index.set(lookup, doc);
    }
  }
  // Never choose one of two conflicting observations by input order.
  if (issues.length) return report();
  const links = view.docs.filter(isStatement);
  if (!matches(subjectRef, profile.subject)) issue('subject', subject);
  resolve(docs, subjectRef, 'subject');
  if (!Number.isFinite(Date.parse(view.cutoff))) issue('cutoff', subject);

  function concept(value, scheme, extensions = []) {
    if (!isConcept(value)) return issue('concept', id(value));
    const doc = resolve(terms, value, 'concept');
    if (!doc) return;
    const fields = doc.spec?.skos;
    const memberships = new Set([fields?.inScheme].flat().map(id));
    if (memberships.has(key(scheme))) {
      resolve(terms, scheme, 'scheme');
      return;
    }
    const allowed = extensions.map(key).filter(candidate => memberships.has(candidate));
    if (!allowed.length) return issue('scheme', id(value));
    if (!allowed.some(candidate => complete(candidate) && terms.has(candidate))) {
      const partial = allowed.some(candidate => !complete(candidate));
      issue('scheme', id(value), partial ? 'indeterminate' : 'violated');
    }
    const broader = [fields.broader].flat();
    if (broader.length !== 1 || !broader[0]) return issue('broader', id(value));
    concept(broader[0], scheme);
  }

  function parentKey(link) {
    const parent = link.metadata.annotations?.['iac.chthonios.org/parent-resource'];
    if (typeof parent === 'string') return parent.replace(/[^/]+$/, name => name.toLowerCase());
  }

  function select(graph, who, predicate, minimum, maximum) {
    const rule = key(predicate);
    resolve(terms, predicate, 'predicate');
    const lookup = JSON.stringify([graph, who, rule]);
    const found = [];
    for (const link of links) {
      const { spec } = link;
      if (id(spec.subject) !== who || id(spec.predicate) !== rule) continue;
      const contextMatches = id(spec.context) === graph;
      const parentMatches = parentKey(link) === graph;
      if (contextMatches !== parentMatches) issue('parent', key(ref(link)), 'violated', who);
      else if (contextMatches) found.push(link);
    }
    if (!complete(lookup)) issue(rule, lookup, 'indeterminate', who);
    else if (found.length < minimum) issue(rule, lookup, 'violated', who);
    if (found.length > maximum) issue(rule, 'maximum', 'violated', who);
    return found;
  }

  function checkLink(graph, link, rule) {
    const linkId = key(ref(link));
    const value = link.spec.object;
    if (rule.literal) {
      const text = value?.datatype === 'xsd:string' ? value.value : value;
      if (typeof text !== 'string' || !text.length) issue('literal', linkId);
    } else {
      if (rule.targets && !rule.targets.some(type => matches(value, type))) issue('type', linkId);
      if (rule.scheme) concept(value, rule.scheme, rule.allowedExtensionSchemes);
      else resolve(terms.has(id(value)) || isConcept(value) ? terms : docs, value, 'target');
    }
    for (const side of ['subject', 'object']) {
      if (rule.pin === side || rule.pin === 'both') issue(side + 'Revision', linkId, checkPin(view, link, side));
    }
    if (!metadata.has(key(rule.predicate))) {
      for (const record of select(graph, linkId, status, 1, 1)) concept(record.spec.object, lifecycle);
    }
  }

  for (const mode of new Set(profile.links.map(rule => rule.graph))) {
    const scope = view[mode];
    if (!scope) {
      issue(mode, 'missing scope', 'indeterminate');
      continue;
    }
    const graph = key(scope.graph);
    if (!matches(scope.graph, { apiVersion: 'prov.chthonios.org/v1', kind: 'Entity' })) issue(mode, graph);
    resolve(docs, scope.graph, mode);
    const owner = view.owners.get(graph);
    if (!owner) issue('owner', graph, complete(graph) ? 'violated' : 'indeterminate');
    else if (id(owner) !== key(scope.owner)) issue('owner', graph);
    else resolve(docs, owner, 'owner');

    const rules = profile.links.filter(rule => rule.graph === mode);
    if (profile.closedNamespaces?.length) {
      const lookup = JSON.stringify([graph, subject, '*']);
      if (!complete(lookup)) issue('closure', lookup, 'indeterminate');
      for (const link of links) {
        const { spec } = link;
        if ((id(spec.context) !== graph && parentKey(link) !== graph) || id(spec.subject) !== subject ||
            !profile.closedNamespaces.includes(spec.predicate.namespace)) continue;
        const predicate = id(spec.predicate);
        if (predicate !== key(status) && !rules.some(rule => key(rule.predicate) === predicate)) {
          issue('closure', predicate);
        }
      }
    }
    for (const rule of rules) {
      for (const link of select(graph, subject, rule.predicate, rule.minimum, rule.maximum)) {
        checkLink(graph, link, rule);
      }
    }
  }
  return report();

  function report() {
    issues.sort((a, b) => a.rule.localeCompare(b.rule) || a.subject.localeCompare(b.subject) ||
      String(a.evidence).localeCompare(String(b.evidence)) || a.result.localeCompare(b.result));
    const result = issues.some(i => i.result === 'violated') ? 'violated' : issues.length ? 'indeterminate' : 'satisfied';
    return { result, issues };
  }
}
