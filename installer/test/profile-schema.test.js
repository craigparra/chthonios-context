import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { stringify } from 'yaml'

const root = fileURLToPath(new URL('../../', import.meta.url))
const valid = {
  version: '1',
  operation: 'adopt',
  subject: { apiVersion: 'lesson.chthonios.org/v1', kind: 'Adoption' },
  links: [{
    predicate: {
      apiVersion: 'owl.chthonios.org/v1', namespace: 'lesson', kind: 'ObjectProperty', name: 'adoptsRevision',
    },
    minimum: 1,
    maximum: 1,
    targets: [{ apiVersion: 'lesson.chthonios.org/v1', kind: 'LessonRevision' }],
    graph: 'owning',
    pin: 'object',
  }],
}
const rule = valid.links[0]

function validate(document) {
  const input = typeof document === 'string' ? document : stringify(document)
  const result = spawnSync('.venv/bin/python', ['-I', 'tools/validate-profiles.py', '-'], {
    cwd: root, input, encoding: 'utf8',
  })
  assert.ifError(result.error)
  return result
}

function withRule(patch) {
  return { ...valid, links: [{ ...rule, ...patch }] }
}

function expectInvalid(profile, field) {
  const result = validate(profile)
  assert.equal(result.status, 1, result.stdout + result.stderr)
  assert.ok(result.stderr.includes('<stdin>'), result.stderr)
  assert.ok(result.stderr.includes(field), result.stderr)
}

test('closed profile version 1', () => {
  const result = validate(valid)
  assert.equal(result.status, 0, result.stderr)
  for (const [patch, field] of [
    [{ path: '*' }, 'path'],
    [{ maximum: -1 }, 'maximum'],
    [{ minimum: 2, maximum: 1 }, 'maximum'],
    [{ pin: 'other' }, 'pin'],
    [{ predicate: { ...rule.predicate, namespace: undefined } }, 'namespace'],
    [{ predicate: { ...rule.predicate, extra: true } }, 'extra'],
    [{ graph: 'remote' }, 'graph'],
    [{ targets: [] }, 'links[0]'],
  ]) {
    expectInvalid(withRule(patch), field)
  }
  expectInvalid({ ...valid, version: '2' }, 'version')
  expectInvalid({ ...valid, version: 1 }, 'version')
  expectInvalid({ ...valid, links: [] }, 'links')
  expectInvalid({ ...valid, operation: '' }, 'operation')
  expectInvalid({ ...valid, subject: { ...valid.subject, namespace: 'lesson' } }, 'namespace')
  expectInvalid({ ...valid, closedNamespaces: ['lesson', 'lesson'] }, 'closedNamespaces')
})

test('each link has one object constraint and a literal can pin its subject', () => {
  const literal = withRule({ targets: undefined, literal: 'string', pin: 'subject' })
  assert.equal(validate(literal).status, 0)
  for (const pin of ['object', 'both']) {
    expectInvalid({ ...literal, links: [{ ...literal.links[0], pin }] }, 'pin')
  }

  const resource = withRule({ targets: undefined, anyResource: true })
  assert.equal(validate(resource).status, 0)
  expectInvalid(withRule({ anyResource: true }), 'links[0]')
  expectInvalid(withRule({ targets: undefined, anyResource: false }), 'links[0]')
  expectInvalid(withRule({ targets: undefined }), 'links[0]')
})

test('scheme and allowed extension references identify SKOS concept schemes', () => {
  const scheme = {
    apiVersion: 'skos.chthonios.org/v1', namespace: 'lesson', kind: 'ConceptScheme', name: 'core',
  }
  const extension = { ...scheme, namespace: 'team', name: 'local' }
  assert.equal(validate(withRule({ scheme, allowedExtensionSchemes: [extension] })).status, 0)
  expectInvalid(withRule({ scheme: { ...scheme, kind: 'Concept' } }), 'scheme')
  expectInvalid(withRule({ allowedExtensionSchemes: [extension] }), 'scheme')
  expectInvalid(withRule({
    targets: undefined, literal: 'string', pin: 'subject', scheme,
  }), 'scheme')
})

test('duplicate YAML keys and predicate rules are rejected', () => {
  expectInvalid(stringify(valid) + 'operation: other\n', 'operation')
  expectInvalid({ ...valid, links: [
    rule, { ...rule, predicate: { ...rule.predicate, name: 'ADOPTSREVISION' } },
  ] }, 'links[1].predicate')
  expectInvalid(stringify(valid) + '---\n' + stringify(valid), '<stdin>')
})
