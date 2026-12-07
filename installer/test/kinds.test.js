import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plural, listPath } from '../src/kinds.js';

test('plural matches apply.py', () => {
  assert.equal(plural('ObjectProperty'), 'object-properties');
  assert.equal(plural('Class'), 'classes');
  assert.equal(plural('Entity'), 'entities');
  assert.equal(plural('Day'), 'days');
  assert.equal(listPath('owl.chthonios.org/v1', 'ObjectProperty'), 'owl-object-properties');
  assert.equal(listPath('iac.chthonios.org/v1', 'Route'), 'Route');
  assert.equal(listPath('context.chthonios.org/v1', 'Statement'), 'statements');
});
