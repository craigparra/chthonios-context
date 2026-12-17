import assert from 'node:assert/strict';
import test from 'node:test';
import { key } from './memory-profile.js';
import { checkPin } from './revision.js';
import { formation, lessonView, links, ref, reference, resource, search, term } from './lesson-formation.js';

const L1 = ref('LessonRevision', 'L1');

test('two verified observations survive retries, retirement and page order', () => {
  for (const variant of ['ordinary', 'replay', 'retired', 'reversed']) {
    const report = formation(lessonView('formation', variant), L1);
    assert.equal(report.result, 'satisfied', variant);
    assert.equal(report.origins.length, 2);
    assert.deepEqual(report.unverified, ['C-unknown']);
  }
});

const orders = ref('Entity', 'orders');
const knowledge = ref('Entity', 'knowledge');
const stmt = name => ref('Statement', name);
const link = (view, name) => resource(view, stmt(name));
const read = mutate => formation(lessonView('formation', mutate), L1);
function drop(view, target) {
  const doc = resource(view, target);
  assert.ok(doc);
  view.docs.splice(view.docs.indexOf(doc), 1);
}

test('the original mapping and the specific named interpretation must still resolve', () => {
  const mapping = ref('Entity', 'orders-mapping');
  const recreated = read(v => {
    const source = v.bindings.find(b => key(b.link) === key(stmt('source-link')));
    assert.equal(source.revision, '7');
    source.identity = 'replacement';
  });
  assert.equal(recreated.result, 'violated');
  assert.equal(read(v => drop(v, mapping)).result, 'violated');
  assert.equal(read(v => {
    drop(v, mapping);
    v.coverage.delete(key(mapping));
  }).result, 'indeterminate');
  assert.equal(read(v => {
    link(v, 'C1-observation').spec.object.apiVersion = 'rdf.chthonios.org/v1';
  }).result, 'violated');
  assert.equal(read(v => {
    link(v, 'S-orders-reader').spec.subject = ref('IntegrationFlow', 'Returns');
  }).result, 'violated');
  assert.equal(read(v => {
    link(v, 'source-link').spec.object.name = 'ORDERS-MAPPING';
  }).result, 'satisfied');
});

test('attribution, submission, ownership and capture authority are separate', () => {
  const v = lessonView();
  assert.deepEqual(link(v, 'C1-contributor').spec.object, ref('Person', 'Jo'));
  assert.deepEqual(link(v, 'C1-wasAttributedTo').spec.object, ref('Person', 'Sam'));
  assert.equal(link(v, 'C2-contributor').spec.object.kind, 'Organization');
  assert.equal(link(v, 'C-copy-contributor').spec.object.kind, 'SoftwareAgent');
  for (const mutate of [
    v => { link(v, 'C1-contributor').spec.object = ref('Person', 'Sam'); },
    v => { v.owners.set(key(orders), ref('Organization', 'analyst-class')); },
    v => { link(v, 'C-copy-wasAttributedTo').spec.object = ref('Person', 'Jo'); },
    v => { link(v, 'capture-associated').spec.object = ref('Person', 'Sam'); },
    v => { link(v, 'capture-used').spec.object = ref('Entity', 'submission-mandate'); },
    v => drop(v, stmt('C-copy-wasGeneratedBy')),
    v => drop(v, stmt('C1-personaRevision')),
    v => drop(v, stmt('C1-originatingClassRevision')),
    v => drop(v, stmt('C2-authorityBasis')),
    v => drop(v, stmt('L-steward')),
    v => drop(v, stmt('synthesis-curator')),
  ]) assert.equal(read(mutate).result, 'violated', String(mutate));
});

test('a retry cannot switch records and a derivative cannot claim a new origin', () => {
  for (const mutate of [
    f => { f.submissions[1].submission = f.submissions[0].submission; },
    f => { f.assessments[2].origin = 'invented'; },
    f => { f.assessments[2].judgement = 'independent'; },
    f => { f.assessments[1].occurrence = f.assessments[0].occurrence; },
    f => { f.assessments[1].origin = f.assessments[0].origin; },
    f => { f.assessments[1].assessor = ref('Person', 'Jo'); },
    f => { f.assessments.push({ ...f.assessments[0], judgement: 'unverified' }); },
  ]) assert.equal(read(v => mutate(v.formation)).result, 'violated', String(mutate));
  const incomplete = read(v => { v.formation.assessments[1].recordedAt = '2027-01-01T00:00:00Z'; });
  assert.equal(incomplete.origins.length, 1);
  assert.deepEqual(incomplete.unverified, ['C-unknown', 'C2']);
});

test('both original analysts retire, the class persists and the successor cannot see the private note', () => {
  const view = lessonView('formation', 'retired');
  const { custody } = view.formation;
  assert.deepEqual(custody.retirements.filter(r => r.at <= view.cutoff).map(r => r.person.name), ['Sam', 'Jo']);
  assert.equal(view.owners.get(key(custody.graph)).name, 'analyst-class');
  assert.equal(formation(view, L1).result, 'satisfied');
  custody.privateNote.readers.push(custody.successor);
  assert.equal(formation(view, L1).result, 'violated');
  custody.privateNote.readers.pop();
  drop(view, custody.successor);
  assert.equal(formation(view, L1).result, 'violated');
});

const outgoing = (view, subject, role) => links(view, knowledge, subject, term('lesson', role));
test('direct interpretation as a synthesis input needs neither Claim nor Recollection', () => {
  const v = lessonView('formation', 'interpretation');
  assert.ok(!v.docs.some(d => ['Claim', 'Recollection'].includes(d.kind)));
  const inputs = outgoing(v, L1, 'synthesisedFrom').map(d => d.spec.object);
  assert.deepEqual(inputs.at(-1), stmt('S-orders-reader'));
  assert.equal(formation(v, L1).result, 'satisfied');
  drop(v, stmt('L1-interpretation-object'));
  assert.equal(formation(v, L1).result, 'violated');
});

test('the optional Claim identifies the proposition separately', () => {
  const v = lessonView('formation', 'claim');
  const input = link(v, 'L1-claim').spec.object;
  assert.deepEqual(input, ref('Claim', 'alias-interpretation'));
  assert.equal(formation(v, L1).result, 'satisfied');
  drop(v, stmt('claim-expression'));
  assert.equal(formation(v, L1).result, 'violated');
});

test('technique and heuristic can overlap within the LessonType scheme', () => {
  const v = lessonView('formation', 'overlap');
  assert.deepEqual(outgoing(v, L1, 'lessonType').map(d => d.spec.object.name), ['technique', 'heuristic']);
  assert.equal(formation(v, L1).result, 'satisfied');
  link(v, 'L1-heuristic').spec.object = ref('Concept', 'mandatory', 'lesson');
  assert.equal(formation(v, L1).result, 'violated');
});

test('Lesson supersession does not imply revision supersession', () => {
  const v = lessonView('formation', 'relationships');
  const lesson = ref('Lesson', 'L');
  assert.deepEqual(outgoing(v, lesson, 'supersedes').map(reference), [stmt('L-replaces')]);
  assert.deepEqual(outgoing(v, L1, 'refines').map(reference), [stmt('L1-refines')]);
  assert.deepEqual(outgoing(v, L1, 'supersedes'), []);
  assert.deepEqual(outgoing(v, lesson, 'refines'), []);
  assert.equal(formation(v, L1).result, 'satisfied');
  link(v, 'L1-refines').spec.object = lesson;
  assert.equal(formation(v, L1).result, 'violated');
});

test('the original synthesis needs both named inputs and an attributed, dated revision', () => {
  const v = lessonView();
  const fields = resource(v, L1).spec.lesson;
  assert.equal(fields.guidance, 'Use a matching alias as evidence of an indirect reader.');
  assert.equal(fields.applicability, 'Eligible reviewed mappings.');
  assert.equal(fields.limitations, 'Assumes unique aliases.');
  assert.deepEqual(outgoing(v, L1, 'synthesisedFrom').map(reference), [stmt('L1-C1'), stmt('L1-C2')]);
  assert.equal(read(v => drop(v, stmt('L1-C1'))).result, 'violated');
  assert.equal(read(v => { delete resource(v, L1).spec.prov.generatedAtTime; }).result, 'violated');
  assert.equal(read(v => { delete resource(v, L1).spec.lesson.rationale; }).result, 'violated');
  assert.equal(read(v => { link(v, 'L1-author').spec.object = ref('Person', 'Jo'); }).result, 'violated');
});

test('each original Contribution must have an independent submission record', () => {
  const report = read(v => {
    const c2 = link(v, 'L1-C2').spec.object;
    v.formation.submissions = v.formation.submissions.filter(s => key(s.record) !== key(c2));
  });
  assert.equal(report.result, 'violated');
  assert.deepEqual(report.origins, []);
});

test('two individually valid source pins must identify the same historical mapping', () => {
  for (const [field, predicate] of [['revision', 'resourceRevision'], ['issuer', 'issuingContext'], ['identity', 'resourceIdentity']]) {
    const v = lessonView();
    const source = link(v, 'source-link');
    const pin = link(v, 'source-link-object');
    // Fork only C1's pin. The source occurrence and C-copy keep mapping 7.
    const version = structuredClone(resource(v, pin.spec.object));
    version.metadata.name = 'other-version';
    pin.spec.object = reference(version);
    v.docs.push(version);
    v.coverage.set(key(reference(version)), 'complete');
    for (const name of ['of', 'issuingContext', 'resourceIdentity', 'resourceRevision']) {
      const metadata = structuredClone(link(v, 'mapping-at-7-' + name));
      metadata.metadata.name = 'other-version-' + name;
      metadata.spec.subject = reference(version);
      if (name === predicate) metadata.spec.object = '8';
      v.docs.push(metadata);
      v.coverage.set(key(reference(metadata)), 'complete');
      v.coverage.set(search(orders, reference(version), metadata.spec.predicate), 'complete');
    }
    v.bindings.find(b => key(b.link) === key(reference(source)))[field] = '8';
    v.formation.submissions.find(s => key(s.record) === key(source.spec.subject)).source[field] = '8';
    assert.equal(checkPin(v, source, 'object'), 'satisfied');
    assert.equal(checkPin(v, link(v, 'S-orders-reader-input'), 'object'), 'satisfied');
    assert.equal(formation(v, L1).result, 'violated', field);
  }
});

test('the note grant excludes the curator and unrelated readers', () => {
  for (const readers of [[ref('Person', 'Sam'), ref('Person', 'curator')], [ref('Person', 'Jo')], []]) {
    assert.equal(read(v => { v.formation.custody.privateNote.readers = readers; }).result, 'violated');
  }
});

test('Claim membership separates the steward’s canonical assertion from the Orders source', () => {
  const v = lessonView('formation', 'claim');
  const canonical = link(v, 'claim-expression').spec.object;
  assert.notDeepEqual(canonical, stmt('S-orders-reader'));
  assert.deepEqual(link(v, 'claim-source').spec.object, stmt('S-orders-reader'));
  assert.deepEqual(resource(v, canonical).spec.context, ref('Entity', 'propositions'));
  assert.deepEqual(link(v, 'S-orders-reader').spec.context, orders);
  assert.deepEqual(formation(v, L1), formation(lessonView('formation', 'interpretation'), L1));
  for (const variant of ['ordinary', 'interpretation']) {
    const direct = lessonView('formation', variant);
    assert.equal(resource(direct, canonical), undefined);
    assert.equal(resource(direct, ref('Entity', 'propositions')), undefined);
    assert.ok(!direct.bindings.some(b => b.link.name.startsWith('claim-')));
  }
});

test('Claim formation needs its graph, steward, attribution and exact historical membership', () => {
  for (const name of ['claim-graph', 'claim-steward', 'claim-author', 'claim-expression-subject',
    'claim-expression-object', 'claim-source-subject', 'claim-source-object', 'canonical-author']) {
    const v = lessonView('formation', 'claim');
    drop(v, stmt(name));
    assert.equal(formation(v, L1).result, 'violated', name);
  }
  for (const change of [
    v => { link(v, 'claim-graph').spec.object = orders; },
    v => { link(v, 'claim-expression').spec.object = stmt('S-orders-reader'); },
    v => { link(v, 'K-reader').spec.context = orders; },
    v => { link(v, 'K-reader').spec.subject = ref('IntegrationFlow', 'Returns'); },
    v => { v.bindings.find(b => b.link.name === 'claim-source').identity = 'recreated'; },
    v => {
      v.cutoff = '2026-12-02T12:00:00Z';
      v.bindings.find(b => b.link.name === 'claim-expression').recordedAt = v.cutoff;
    },
    v => { v.formation.claim.canonical.link = stmt('claim-source'); },
  ]) {
    const v = lessonView('formation', 'claim');
    change(v);
    assert.equal(formation(v, L1).result, 'violated', String(change));
  }
  const v = lessonView('formation', 'claim');
  v.coverage.delete(search(ref('Entity', 'propositions'), ref('Claim', 'alias-interpretation'), term('claim', 'qualification')));
  assert.equal(formation(v, L1).result, 'indeterminate');
});

test('Lesson records use named links even when inline values agree', () => {
  for (const [subject, group, field, value] of [
    [L1, 'lesson', 'lessonType', [ref('Concept', 'technique', 'lesson')]],
    [ref('Lesson', 'L'), 'lesson', 'steward', ref('Organization', 'orders-team')],
    [ref('Contribution', 'C1'), 'prov', 'wasAttributedTo', ref('Person', 'Jo')],
  ]) {
    assert.equal(read(v => {
      const spec = resource(v, subject).spec;
      (spec[group] ??= {})[field] = value;
    }).result, 'violated', field);
  }
});

test('a later self-consistent pin cannot replace the historical Claim expression', () => {
  const v = lessonView('formation', 'claim');
  const expression = link(v, 'claim-expression');
  link(v, 'propositions-K-reader-v1-resourceRevision').spec.object = '2';
  v.bindings.find(b => b.link.name === 'claim-expression' && b.side === 'object').revision = '2';
  assert.equal(checkPin(v, expression, 'object'), 'satisfied');
  assert.equal(formation(v, L1).result, 'violated');
});
