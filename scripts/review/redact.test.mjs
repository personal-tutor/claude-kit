import assert from 'node:assert/strict';
import { test } from 'node:test';

import { redact } from './redact.mjs';

test('redact hides Claude tokens', () => {
  assert.equal(redact('a sk-ant-oat01-AbC_d-9 b'), 'a [REDACTED] b');
});

test('redact hides GitHub tokens', () => {
  assert.equal(redact('ghs_AbC123 ghp_x github_pat_11A_b'), '[REDACTED] [REDACTED] [REDACTED]');
});
