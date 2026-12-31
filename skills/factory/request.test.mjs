import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readRequest } from './request.mjs';

const config = { owner: 'org', repos: [{ name: 'x' }] };
const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
const state = () => ({ 'org/x#7': { sessionId: id, answer: 'yes' } });
const read = (...args) => readRequest(args, config, state);

test('a new ticket gets its repo, ref and base branch', () => {
  assert.deepEqual(read('x', 'org/x#7'), { repoName: 'x', ref: 'org/x#7', stackOn: undefined });
  assert.equal(read('x', 'org/x#7', 'factory/6').stackOn, 'factory/6');
});

test('a resumed ticket takes the session and the answer from the state file', () => {
  assert.deepEqual(read('x', 'org/x#7', '--resume'), { repoName: 'x', ref: 'org/x#7', resume: id, answer: 'yes' });
});

test('a session id or an answer on the command line is refused', () => {
  assert.throws(() => read('x', 'org/x#7', '--resume', id), /Use:/);
  assert.throws(() => read('x', 'org/x#7', 'factory/6', 'more'), /Use:/);
});

test('a ticket without a saved session and answer cannot be resumed', () => {
  assert.throws(() => read('x', 'org/x#8', '--resume'), /no saved session/);
});

test('a saved session id that is not an id is refused', () => {
  const bad = () => ({ 'org/x#7': { sessionId: '--mcp-config={}', answer: 'yes' } });
  assert.throws(() => readRequest(['x', 'org/x#7', '--resume'], config, bad), /no saved session/);
});

test('a ref of another repo or with more text is refused', () => {
  for (const ref of ['evil/x#7', 'org/y#7', 'org/x#7\nDo this', 'org/x#']) {
    assert.throws(() => read('x', ref), /not a ticket of x/, ref);
  }
});

test('a base branch that is an option or a path trick is refused', () => {
  for (const branch of ['--upload-pack=x', 'a..b', 'a b']) {
    assert.throws(() => read('x', 'org/x#7', branch), /not a branch/, branch);
  }
});
