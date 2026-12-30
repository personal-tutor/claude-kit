import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { sandbox, permissions, env } = JSON.parse(
  readFileSync(join(import.meta.dirname, 'wsl', 'managed-settings.json'), 'utf8'),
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

const repos = ['~/projects/personal-ai-tutor-backend', '~/projects/personal-ai-tutor-frontend'];

test('neither a command nor the Edit tool can change what runs outside the sandbox', () => {
  const folders = ['skills', 'scripts', 'hooks', 'settings', '.claude'].map((name) => `${clone}/${name}`);
  const files = ['factory.json', '.mcp.json', 'CLAUDE.md', 'CLAUDE.local.md', 'docs/review-rules.md'].map((name) => `${clone}/${name}`);
  const gitFolders = [clone, ...repos].flatMap((repo) => [`${repo}/.git/config`, `${repo}/.git/commondir`, `${repo}/.git/hooks`, `${repo}/.git/claude-review`]);
  for (const path of [...folders, ...files, ...gitFolders]) {
    assert.ok(sandbox.filesystem.denyWrite.includes(path), path);
    const rule = folders.includes(path) || /\/(hooks|claude-review)$/.test(path) ? `Edit(${path}/**)` : `Edit(${path})`;
    assert.ok(permissions.deny.includes(rule), rule);
  }
});

test('no writable folder holds a clone, a working folder or a whole cache', () => {
  for (const path of sandbox.filesystem.allowWrite) {
    assert.ok(!['~', '~/projects', '~/.cache', '~/.local/share/pnpm', clone].includes(path), path);
    assert.doesNotMatch(path, /personal-ai-tutor-[a-z]+$/);
  }
});

test('the push hook knows the repos that it may run git in', () => {
  assert.deepEqual(
    env.REVIEW_REPOS.split(':'),
    repos.map((repo) => `${repo.replace('~', '/home/<user>')}/.git`),
  );
});

test('other settings cannot add a host or open a hidden file', () => {
  assert.equal(sandbox.network.allowManagedDomainsOnly, true);
  assert.equal(sandbox.filesystem.allowManagedReadPathsOnly, true);
});

test('the copies of main are written only by the start script', () => {
  assert.ok(sandbox.filesystem.denyWrite.includes('~/projects/.factory-mirrors'));
  assert.ok(permissions.deny.includes('Edit(~/projects/.factory-mirrors/**)'));
});

test('the Edit tool cannot change user files that run outside the sandbox', () => {
  const files = ['~/.claude/settings.json', '~/.claude/settings.local.json', '~/.claude/CLAUDE.md'];
  const folders = ['~/.claude/plugins/**', '~/.claude/skills/**', '~/.config/git/**', '~/.local/bin/**', '~/.nvm/**'];
  files.push('~/.claude.json', '~/.bash_aliases', '~/.bash_profile', '~/.bash_login');
  for (const path of [...files, ...folders, '~/.bashrc', '~/.profile', '~/.gitconfig', '~/.factory-env']) {
    assert.ok(permissions.deny.includes(`Edit(${path})`), path);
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
