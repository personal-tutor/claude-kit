import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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

test('"ticket" ignores a factory.json of the current folder', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'factory-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const config = { limits: {}, repos: [{ name: 'no-such-repo', path: 'missing', mcp: [], checks: [] }] };
  writeFileSync(join(folder, 'factory.json'), JSON.stringify(config));

  const run = spawnSync(
    process.execPath,
    [join(import.meta.dirname, 'start.mjs'), 'ticket', 'no-such-repo', 'o/r#1'],
    { encoding: 'utf8', cwd: folder },
  );

  assert.equal(run.status, 1);
  assert.match(run.stderr, /not in factory\.json/);
});
