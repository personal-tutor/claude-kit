import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { sandbox, permissions } = JSON.parse(
  readFileSync(join(import.meta.dirname, 'wsl', 'user-settings.json'), 'utf8'),
);
const clone = '~/projects/claude-kit';

test('no command runs without the sandbox', () => {
  assert.equal(sandbox.enabled, true);
  assert.equal(sandbox.failIfUnavailable, true);
  assert.equal(sandbox.allowUnsandboxedCommands, false);
});

test('only the factory start script runs outside, by an absolute path', () => {
  assert.deepEqual(sandbox.excludedCommands, [
    'node /home/<user>/projects/claude-kit/skills/factory/start.mjs ticket *',
  ]);
});

test('a session cannot change what the start script loads', () => {
  const denied = sandbox.filesystem.denyWrite;
  for (const path of ['skills', 'factory.json', '.mcp.json']) {
    assert.ok(denied.includes(`${clone}/${path}`), path);
  }
});

test('no writable folder holds the whole claude-kit clone or a working folder', () => {
  for (const path of sandbox.filesystem.allowWrite) {
    assert.ok(!['~', '~/projects', clone].includes(path), path);
    assert.doesNotMatch(path, /personal-ai-tutor-[a-z]+$/);
  }
});

test('the network is a list of exact hosts', () => {
  assert.equal(sandbox.network.strictAllowlist, true);
  for (const domain of sandbox.network.allowedDomains) assert.doesNotMatch(domain, /\*/);
});

test('the Read tool cannot open the sign-in files and the token', () => {
  for (const path of ['~/.claude/.credentials.json', '~/.factory-env', '~/.ssh/**']) {
    assert.ok(permissions.deny.includes(`Read(${path})`), path);
  }
});
