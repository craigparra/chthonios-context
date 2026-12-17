import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { key, readExample } from './memory-profile.js';
import { checkPin } from './revision.js';

const file = (path) => fileURLToPath(new URL(path, import.meta.url));
const docs = readExample([file('../../context/examples/revision.yaml')]);
const terms = [
  ...readExample([file('../../context/revisions.yaml')]),
  ...readExample([file('../../prov/properties.yaml')]).filter((term) => term.metadata.name === 'used'),
];
const facts = JSON.parse(readFileSync(file('../../context/examples/revision.json'), 'utf8'));
const ref = ({ apiVersion, kind, metadata: { namespace, name } }) => ({ apiVersion, kind, namespace, name });
const find = (docs, name) => docs.find((doc) => doc.metadata.name === name);
const search = ({ context, subject, predicate }) => JSON.stringify([key(context), key(subject), key(predicate)]);

function example() {
  const view = {
    docs: structuredClone(docs),
    terms,
    owners: new Map(facts.owners.map(({ graph, owner }) => [key(graph), owner])),
    bindings: structuredClone(facts.bindings),
    cutoff: facts.cutoff,
    coverage: new Map(),
  };
  for (const doc of [...docs, ...terms]) view.coverage.set(key(ref(doc)), 'complete');
  for (const doc of docs.filter((d) => d.kind === 'Statement')) {
    view.coverage.set(search(doc.spec), 'complete');
  }
  return view;
}

function pin(scenario, side = 'object') {
  const view = example();
  const link = find(view.docs, 'source-link');
  const mapping = view.bindings.find((binding) => binding.side === 'object');
  switch (scenario) {
    case 'original': break;
    case 'recreated': mapping.identity = 'mapping-42'; break;
    case 'wrong-end': find(view.docs, 'mapping-original').spec.object = link.spec.subject; break;
    case 'wrong-api': find(view.docs, 'mapping-original').spec.object.apiVersion = 'rdfs.chthonios.org/v1'; break;
    case 'revision-8': find(view.docs, 'mapping-revision').spec.object = '8'; break;
    case 'wrong-issuer': find(view.docs, 'mapping-issuer').spec.object = 'urn:example:another'; break;
    case 'wrong-graph': find(view.docs, 'source-pin').metadata.annotations['iac.chthonios.org/parent-resource'] += '-other'; break;
    case 'restricted':
      view.coverage.delete(key(mapping.endpoint));
      view.docs = view.docs.filter((doc) => key(ref(doc)) !== key(mapping.endpoint));
      view.bindings = view.bindings.filter((binding) => binding !== mapping);
      break;
    case 'dangling':
      view.docs = view.docs.filter((doc) => key(ref(doc)) !== key(mapping.endpoint));
      break;
    case 'future-only': mapping.recordedAt = '2026-12-18T00:00:00Z'; break;
    case 'recreated-later':
      view.bindings.push({ ...mapping, identity: 'mapping-42', recordedAt: '2026-12-18T00:00:00Z' });
      break;
    case 'conflicting-binding': view.bindings.push({ ...mapping, identity: 'mapping-42' }); break;
    case 'conflict-with-restricted-pin':
      view.bindings.push({ ...mapping, identity: 'mapping-42' });
      view.coverage.delete(search(find(view.docs, 'source-pin').spec));
      view.docs = view.docs.filter((doc) => doc.metadata.name !== 'source-pin');
      break;
    case 'case-insensitive': link.spec.object.name = 'ORDERS-MAPPING'; break;
    case 'partial-pin': view.coverage.set(search(find(view.docs, 'source-pin').spec), 'partial'); break;
    case 'duplicate-pin': {
      const duplicate = structuredClone(find(view.docs, 'source-pin'));
      duplicate.metadata.name = 'second-source-pin';
      view.docs.push(duplicate);
      view.coverage.set(search(duplicate.spec), 'partial');
      break;
    }
    default: assert.fail(scenario);
  }
  return checkPin(view, link, side);
}

test('mapping at 7', () => {
  assert.equal(pin('original'), 'satisfied');
  assert.equal(pin('case-insensitive'), 'satisfied');
  assert.equal(pin('recreated-later'), 'satisfied');
  for (const scenario of ['recreated', 'wrong-end', 'wrong-api', 'revision-8', 'wrong-issuer',
    'wrong-graph', 'duplicate-pin', 'dangling', 'future-only', 'conflicting-binding', 'conflict-with-restricted-pin']) {
    assert.equal(pin(scenario), 'violated', scenario);
  }
  assert.equal(pin('restricted'), 'indeterminate');
  assert.equal(pin('partial-pin'), 'indeterminate');
  assert.equal(pin('original', 'subject'), 'satisfied');
});

test('a visible revision Entity requires complete resolution coverage', () => {
  const view = example();
  const link = find(view.docs, 'source-link');
  const revision = find(view.docs, 'mapping-at-7');
  const lookup = key(ref(revision));

  view.coverage.set(lookup, 'partial');
  assert.equal(checkPin(view, link, 'object'), 'indeterminate');
  view.coverage.delete(lookup);
  assert.equal(checkPin(view, link, 'object'), 'indeterminate');

  view.docs.push(structuredClone(revision));
  assert.equal(checkPin(view, link, 'object'), 'violated');
});
