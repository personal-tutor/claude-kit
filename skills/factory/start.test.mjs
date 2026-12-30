import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';

test('"--resume" without a session id is refused', () => {
  for (const id of [[], ['']]) {
    const run = spawnSync(
      process.execPath,
      [join(import.meta.dirname, 'start.mjs'), 'ticket', 'claude-kit', 'o/r#1', '--resume', ...id],
      { encoding: 'utf8', input: 'yes', cwd: join(import.meta.dirname) },
    );
    assert.equal(run.status, 1);
    assert.match(run.stderr, /needs a session ID/);
  }
});
