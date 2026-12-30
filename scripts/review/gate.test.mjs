import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';

import { countHigh } from './gate.mjs';

const run = (output) =>
  spawnSync(process.execPath, [join(import.meta.dirname, 'gate.mjs')], {
    env: { ...process.env, REVIEW_OUTPUT: output },
    encoding: 'utf8',
  });

test('counts only high findings', () => {
  const findings = [{ severity: 'high' }, { severity: 'medium' }, { severity: 'low' }];
  assert.equal(countHigh(JSON.stringify({ findings })), 1);
});

test('the script fails on a high finding and passes without one', () => {
  assert.equal(run('{"findings":[{"severity":"high"}]}').status, 1);
  assert.equal(run('{"findings":[{"severity":"medium"}]}').status, 0);
});

test('no review output is not a pass', () => {
  const result = run('');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No review output/);
});
