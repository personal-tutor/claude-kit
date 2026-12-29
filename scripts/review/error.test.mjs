import assert from 'node:assert/strict';
import { test } from 'node:test';

import { failureReason } from './error.mjs';

test('failureReason returns the error text of the last result', () => {
  const log = [
    { type: 'assistant' },
    { type: 'result', subtype: 'success', is_error: true, result: 'Usage limit reached' },
  ];
  assert.equal(failureReason(log), 'Usage limit reached');
});

test('failureReason lists errors and redacts tokens', () => {
  const log = [
    { type: 'result', subtype: 'error_max_turns', is_error: true, errors: ['bad sk-ant-oat01-x_y'] },
  ];
  assert.equal(failureReason(log), 'bad [REDACTED]');
});

test('failureReason never prints the answer of a successful run', () => {
  const log = [{ type: 'result', is_error: false, result: 'the review' }];
  assert.doesNotMatch(failureReason(log), /the review/);
});

test('failureReason has a text when the error carries none', () => {
  const log = [{ type: 'result', is_error: true }];
  assert.equal(failureReason(log), 'Unknown error.');
});
