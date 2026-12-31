import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const start = (cwd, ...args) =>
  spawnSync(process.execPath, [join(import.meta.dirname, 'start.mjs'), 'ticket', ...args], { encoding: 'utf8', cwd });

test('"--resume" of a ticket without a saved session is refused', () => {
  const ref = 'personal-tutor/personal-ai-tutor-backend#999999';
  const run = start(import.meta.dirname, 'personal-ai-tutor-backend', ref, '--resume');
  assert.equal(run.status, 1);
  assert.match(run.stderr, /no saved session/);
});

test('"ticket" ignores a factory.json of the current folder', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'factory-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const config = { owner: 'o', limits: {}, repos: [{ name: 'no-such-repo', path: 'missing', mcp: [], checks: [] }] };
  writeFileSync(join(folder, 'factory.json'), JSON.stringify(config));

  const run = start(folder, 'no-such-repo', 'o/no-such-repo#1');

  assert.equal(run.status, 1);
  assert.match(run.stderr, /not in factory\.json/);
});
