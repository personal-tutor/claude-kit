import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { bash } from './bash.test-helper.mjs';
import { parseTicket } from './queue.mjs';

const root = join(import.meta.dirname, '..', '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const config = () => JSON.parse(read('factory.json'));
const example = (name) =>
  parseTicket(read(`skills/writing-tickets/${name}`), 'personal-tutor/personal-ai-tutor-frontend');

test('infrastructure is not part of the factory', () => {
  assert.ok(!config().repos.some((r) => r.name.includes('infrastructure')));
});

test('claude-kit is not part of the factory: the WSL token cannot write there', () => {
  assert.ok(!config().repos.some((r) => r.name === 'claude-kit'));
});

test('frontend tickets can read the design in Figma', () => {
  const frontend = config().repos.find((r) => r.name === 'personal-ai-tutor-frontend');
  assert.ok(frontend.mcp.includes('figma'));
});

test('the limits are the agreed ones', () => {
  assert.deepEqual(config().limits, { waitingFeatures: 4, tries: 3, drafts: 5, sessionMinutes: 120 });
});

test('the ticket examples can be read by the queue', () => {
  assert.deepEqual(example('example-ai.md'), { owner: 'me', blockers: [] });
  assert.deepEqual(example('example-frontend.md'), {
    owner: 'Claude',
    blockers: ['personal-tutor/personal-ai-tutor-backend#2'],
  });
});

const pythonChecks = () =>
  config()
    .repos.find((r) => r.name === 'personal-ai-tutor-backend')
    .checks.filter((check) => /\buv\b/.test(check));

// Runs a check as a ticket session does, with a "uv" that only says how it was called.
function runCheck(check, { hasAiService, uvExit = 0 }) {
  const cwd = mkdtempSync(join(tmpdir(), 'checks-'));
  if (hasAiService) mkdirSync(join(cwd, 'ai-service'));
  const script = `uv() { echo "uv $*"; return ${uvExit}; }\n${check}`;
  const { status, stdout } = spawnSync(bash, ['-c', script], { cwd, encoding: 'utf8' });
  return { status, call: stdout.trim() };
}

test('without ai-service the Python checks of the backend pass and do not call uv', () => {
  assert.ok(pythonChecks().length > 0);
  for (const check of pythonChecks()) {
    assert.deepEqual(runCheck(check, { hasAiService: false }), { status: 0, call: '' }, check);
  }
});

test('with ai-service the backend installs, lints, checks the format and tests it', () => {
  assert.deepEqual(
    pythonChecks().map((check) => runCheck(check, { hasAiService: true }).call),
    [
      'uv --directory ai-service sync --locked',
      'uv --directory ai-service run --locked ruff check',
      'uv --directory ai-service run --locked ruff format --check',
      'uv --directory ai-service run --locked pytest',
    ],
  );
});

test('with ai-service a failed uv command fails its check', () => {
  for (const check of pythonChecks()) {
    assert.equal(runCheck(check, { hasAiService: true, uvExit: 1 }).status, 1, check);
  }
});
