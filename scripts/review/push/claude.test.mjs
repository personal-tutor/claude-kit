import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cliArgs } from './claude.mjs';

test('the local review uses a fixed model and can only read', () => {
  const args = cliArgs({ type: 'object' });
  const value = (flag) => args[args.indexOf(flag) + 1];
  assert.equal(value('--model'), 'sonnet');
  assert.equal(value('--effort'), 'medium');
  assert.equal(value('--tools'), 'Read,Grep,Glob');
  assert.equal(value('--permission-mode'), 'dontAsk');
});
