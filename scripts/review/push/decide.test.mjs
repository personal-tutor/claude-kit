import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decide } from './decide.mjs';

const finding = (severity) => ({ severity, file: 'a.js', line: 1, text: 'bad sk-ant-x' });

test('a clean review passes', () => {
  assert.deepEqual(decide([], null), { block: false, state: 'clean' });
});

test('medium and low stop the first push and pass the second', () => {
  const first = decide([finding('low')], null);
  assert.equal(first.block, true);
  assert.equal(first.state, 'shown');
  assert.match(first.message, /push the same commit again/);
  assert.equal(decide([finding('low')], 'shown').block, false);
});

test('high stays blocked', () => {
  const first = decide([finding('high')], null);
  assert.equal(first.state, 'high');
  assert.equal(decide([finding('high')], 'high').block, true);
  assert.match(first.message, /ask the user/);
});

test('the message has no tokens', () => {
  assert.doesNotMatch(decide([finding('high')], null).message, /sk-ant/);
});

test('after three blocked rounds, medium and low pass with the list', () => {
  const result = decide([finding('medium')], null, 3);
  assert.equal(result.block, false);
  assert.match(result.warning, /a\.js:1/);
  assert.equal(decide([finding('medium')], null, 2).block, true);
});

test('the round limit never lets a high finding pass', () => {
  assert.equal(decide([finding('high')], null, 9).block, true);
});
