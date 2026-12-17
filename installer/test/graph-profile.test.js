import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { key, readExample } from './memory-profile.js';
import { evaluate, readProfile } from './graph-profile.js';

const revision = readProfile('revision');
const read = path => readExample([new URL('../../' + path, import.meta.url)]);
const docs = read('context/examples/revision.yaml');
const terms = [...read('context/revisions.yaml'), ...read('context/status.yaml'),
  ...read('prov/properties.yaml').filter(d => d.metadata.name === 'used')];
const facts = JSON.parse(readFileSync(new URL('../../context/examples/revision.json', import.meta.url)));
const ref = ({ apiVersion, kind, metadata: { namespace, name } }) => ({ apiVersion, kind, namespace, name });
const type = ({ apiVersion, kind }) => ({ apiVersion, kind });
const find = (list, name) => list.find(d => d.metadata.name === name);
const search = ({ context, subject, predicate }) => JSON.stringify([key(context), key(subject), key(predicate)]);
const { graph, owner } = facts.owners[0];
const source = find(docs, 'source-link').spec;
const used = { version: '1', operation: 'review', subject: type(source.subject), links: [
  { predicate: source.predicate, graph: 'owning', minimum: 1, maximum: 1, targets: [type(source.object)], pin: 'both' },
] };

function fixture(profile = used, subject = source.subject) {
  const view = structuredClone({ docs, terms, bindings: facts.bindings, cutoff: facts.cutoff,
    owning: { graph, owner }, owners: new Map([[key(graph), owner]]), coverage: new Map() });
  for (const d of [...view.docs, ...view.terms]) view.coverage.set(key(ref(d)), 'complete');
  for (const d of view.docs.filter(d => d.kind === 'Statement')) view.coverage.set(search(d.spec), 'complete');
  return { profile: structuredClone(profile), subject: structuredClone(subject), view,
    link: find(view.docs, 'source-link'), status: find(view.docs, 'source-link-status') };
}

function check({ profile, subject, view }, expected, label) {
  const report = evaluate(profile, subject, view);
  assert.equal(report.result, expected, label + JSON.stringify(report.issues));
  assert.equal(report.issues.length === 0, expected === 'satisfied');
  view.docs.reverse();
  view.terms.reverse();
  view.bindings.reverse();
  assert.deepEqual(evaluate(profile, subject, view), report);
}

test('the revision profile requires exactly four single-valued owning predicates', () => {
  const expected = ['revisionOf', 'issuingContext', 'resourceIdentity', 'resourceRevision'].map((name, i) => ({
    predicate: { apiVersion: 'owl.chthonios.org/v1', namespace: 'context',
      kind: i ? 'DatatypeProperty' : 'ObjectProperty', name },
    minimum: 1, maximum: 1, graph: 'owning', ...(i ? { literal: 'string' } : { anyResource: true }),
  }));
  assert.deepEqual(revision, { version: '1', operation: 'verify-revision', subject: type(graph), links: expected });
  assert.throws(() => readProfile('../v1/revision'));
  const f = fixture(revision, ref(find(docs, 'mapping-at-7')));
  check(f, 'satisfied');
  const issuer = find(f.view.docs, 'mapping-issuer');
  issuer.spec.object = 'opaque';
  check(f, 'satisfied');
  issuer.spec.object = { datatype: 'xsd:integer', value: '7' };
  check(f, 'violated');
  issuer.spec.object = 'opaque';
  find(f.view.docs, 'mapping-original').spec.object = 'not a reference';
  check(f, 'violated');
});

test('partial views never establish exact counts and visible conflicts win', () => {
  for (const [expected, changes] of Object.entries({
    satisfied: {
      complete() {},
      case({ subject, link }) { subject.name = subject.name.toUpperCase(); link.spec.predicate.name = 'USED'; },
    },
    indeterminate: {
      page({ view }) { view.coverage.delete(search(source)); },
      protected({ view }) { view.coverage.delete(key(source.object)); },
      subject({ view, subject }) { view.coverage.delete(key(subject)); },
      unknownOwner({ view }) { view.owners.clear(); view.coverage.delete(key(graph)); },
      hiddenStatus({ view, status }) { view.coverage.delete(search(status.spec)); },
      hiddenTerm({ view }) { view.coverage.delete(key(source.predicate)); },
      missingPage({ view, link }) { view.docs.splice(view.docs.indexOf(link), 1); view.coverage.delete(search(source)); },
    },
    violated: {
      duplicate({ view, link }) { const copy = structuredClone(link); copy.metadata.name += '-2'; view.docs.push(copy); },
      duplicateOnPage({ view, link, profile }) {
        delete profile.links[0].pin;
        view.coverage.clear();
        const copy = structuredClone(link); copy.metadata.name += '-2'; view.docs.push(copy);
      },
      wrongApi({ link, view }) { link.spec.object.apiVersion = 'rdf.chthonios.org/v1'; view.coverage.clear(); },
      wrongParent({ link }) { link.metadata.annotations = {}; },
      wrongGraph({ link }) { link.spec.context.name += '-other'; },
      wrongOwner({ view }) { view.owners.set(key(graph), source.subject); },
      dangling({ view }) { view.docs = view.docs.filter(d => key(ref(d)) !== key(source.object)); },
      missingSubject({ view, subject }) { view.docs = view.docs.filter(d => key(ref(d)) !== key(subject)); },
      wrongSubject({ profile }) { profile.subject.kind = 'Entity'; },
      missing({ view, link }) { view.docs.splice(view.docs.indexOf(link), 1); },
      rdfStatement({ link }) { link.apiVersion = 'rdf.chthonios.org/v1'; },
      predicate({ link }) { link.spec.predicate.namespace = 'other'; },
      termCollision({ view }) { view.terms.push(find(view.terms, 'used')); },
      collision({ view, link }) { const copy = structuredClone(link); copy.metadata.name = 'SOURCE-LINK'; view.docs.push(copy); },
      missingStatus({ view, status }) { view.docs.splice(view.docs.indexOf(status), 1); },
      duplicateStatus({ view, status }) { const copy = structuredClone(status); copy.metadata.name += '-2'; view.docs.push(copy); },
      wrongScheme({ view }) { find(view.terms, 'candidate').spec.skos.inScheme.name = 'other'; },
      wrongStatusGraph({ status }) { status.spec.context.name += '-other'; },
      pin({ view }) { view.bindings.find(b => b.side === 'subject').identity += '-other'; },
    },
  })) for (const [label, change] of Object.entries(changes)) {
    const f = fixture();
    change(f);
    check(f, expected, label);
  }
});

test('authorised asserting graph is independent of the reviewed subject', () => {
  const f = fixture();
  f.profile.links[0].graph = 'asserting';
  f.view.asserting = f.view.owning;
  f.view.owning = { graph: source.object, owner: source.subject };
  check(f, 'satisfied');
  f.view.asserting = f.view.owning;
  check(f, 'violated');
});

test('closure checks selected namespaces only and needs enumeration coverage', () => {
  const f = fixture();
  const extra = structuredClone(f.link);
  extra.metadata.name = 'other';
  extra.spec.predicate.name = 'other';
  f.view.docs.push(extra);
  check(f, 'satisfied');
  f.profile.closedNamespaces = ['context'];
  check(f, 'indeterminate');
  f.view.coverage.set(JSON.stringify([key(graph), key(f.subject), '*']), 'complete');
  check(f, 'satisfied');
  f.profile.closedNamespaces.push('prov');
  check(f, 'violated');
});

test('an allowed local concept must map directly and uniquely to the core scheme', () => {
  const f = fixture();
  const { object } = f.status.spec;
  const scheme = ref(find(f.view.terms, 'StatementStatus'));
  const local = { ...scheme, namespace: 'local' };
  const rule = f.profile.links[0];
  delete rule.pin;
  rule.targets = [type(object)];
  rule.scheme = scheme;
  f.link.spec.object = object;
  check(f, 'satisfied');
  const concept = structuredClone(find(f.view.terms, 'candidate'));
  concept.metadata.namespace = 'local';
  concept.spec.skos = { inScheme: local, broader: [object] };
  f.view.terms.push(concept, { ...type(local), metadata: local });
  f.view.coverage.set(key(local), 'complete').set(key(ref(concept)), 'complete');
  f.link.spec.object = ref(concept);
  check(f, 'violated');
  rule.allowedExtensionSchemes = [local];
  check(f, 'satisfied');
  concept.spec.skos.inScheme = [{ ...local, namespace: 'unrelated' }, local];
  check(f, 'satisfied');
  const alternate = { ...local, namespace: 'alternate' };
  f.view.terms.push({ ...type(alternate), metadata: alternate });
  concept.spec.skos.inScheme = [alternate, local];
  rule.allowedExtensionSchemes = [alternate, local];
  check(f, 'satisfied');
  rule.allowedExtensionSchemes.reverse();
  check(f, 'satisfied');
  f.view.coverage.delete(key(local));
  check(f, 'indeterminate');
  f.view.coverage.set(key(local), 'complete');
  concept.spec.skos.broader.push(ref(find(f.view.terms, 'draft')));
  check(f, 'violated');
  concept.spec.skos.broader = [ref(concept)];
  check(f, 'violated');
});

test('two names for links to the same object require separate status observations', () => {
  const f = fixture();
  delete f.profile.links[0].pin;
  f.profile.links[0].maximum = 2;
  const copy = structuredClone(f.link);
  copy.metadata.name = 'another-link';
  f.view.docs.push(copy);
  const other = structuredClone(f.status);
  other.spec.subject = ref(copy);
  other.metadata.name = 'another-status';
  check(f, 'indeterminate');
  f.view.coverage.set(search(other.spec), 'complete');
  check(f, 'violated');
  f.view.docs.push(other);
  check(f, 'satisfied');
  f.profile.links[0].maximum = 1;
  check(f, 'violated');
});

test('resolve a named Statement as an endpoint by its own full identity', () => {
  const f = fixture();
  const target = ref(find(f.view.docs, 'mapping-original'));
  delete f.profile.links[0].pin;
  f.profile.links[0].targets = [type(target)];
  f.link.spec.object = target;
  check(f, 'satisfied');
  f.view.docs = f.view.docs.filter(d => key(ref(d)) !== key(target));
  check(f, 'violated');
  f.view.coverage.delete(key(target));
  check(f, 'indeterminate');
  target.apiVersion = 'rdf.chthonios.org/v1';
  check(f, 'violated');
});

test('a qualified core membership also works inside a SKOS array', () => {
  const f = fixture();
  const fields = find(f.view.terms, 'candidate').spec.skos;
  const core = fields.inScheme;
  fields.inScheme = [{ ...core, name: core.name.toUpperCase() }];
  check(f, 'satisfied');
  fields.inScheme = [{ ...core, namespace: 'other' }];
  check(f, 'violated');
  fields.inScheme.push(core);
  check(f, 'satisfied');
});

test('a second link cannot contradict its parent graph even alongside a valid link', () => {
  const f = fixture();
  const extra = structuredClone(f.link);
  extra.metadata.name = 'contradiction';
  extra.spec.context = source.object;
  f.view.docs.push(extra);
  check(f, 'violated');
  f.view.coverage.clear();
  check(f, 'violated');
  extra.metadata.annotations['iac.chthonios.org/parent-resource'] = key(source.object);
  check(f, 'indeterminate');
});

test('neighbouring records retain their own inline PROV relationships', () => {
  const f = fixture();
  const doc = f.view.docs.find(d => key(ref(d)) === key(f.subject));
  doc.spec.prov = { ...doc.spec.prov, wasAttributedTo: owner };
  check(f, 'satisfied', 'legacy fields');
});
