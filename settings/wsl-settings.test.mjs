import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { sandbox, permissions, env, hooks } = JSON.parse(
  readFileSync(join(import.meta.dirname, 'wsl', 'managed-settings.json'), 'utf8'),
);
// Outside the home folder, so one rule can protect all of it.
const base = '/srv/factory';
const kit = `${base}/claude-kit`;
const repos = [`${base}/personal-ai-tutor-backend`, `${base}/personal-ai-tutor-frontend`];
// A permission rule writes an absolute path with "//".
const edit = (path) => `Edit(/${path})`;

test('no command runs without the sandbox', () => {
  assert.equal(sandbox.enabled, true);
  assert.equal(sandbox.failIfUnavailable, true);
  assert.equal(sandbox.allowUnsandboxedCommands, false);
});

test('only the factory start script runs outside, by an absolute path', () => {
  assert.deepEqual(sandbox.excludedCommands, [`node ${kit}/skills/factory/start.mjs ticket *`]);
});

test('the Edit tool cannot change anything in the home folder', () => {
  assert.ok(permissions.deny.includes('Edit(~/**)'));
});

test('neither a command nor the Edit tool can change what runs outside the sandbox', () => {
  const folders = ['skills', 'scripts', 'hooks', 'settings', '.claude'].map((name) => `${kit}/${name}`);
  // No ticket is done in claude-kit, so nothing there writes its git folder.
  folders.push(`${base}/.factory-mirrors`, `${kit}/.git`);
  const files = ['factory.json', '.mcp.json', 'CLAUDE.md', 'CLAUDE.local.md', 'docs/review-rules.md'].map(
    (name) => `${kit}/${name}`,
  );
  for (const repo of repos) {
    folders.push(`${repo}/.git/hooks`, `${repo}/.git/claude-review`);
    files.push(`${repo}/.git/config`, `${repo}/.git/commondir`);
  }
  for (const path of [...folders, ...files]) assert.ok(sandbox.filesystem.denyWrite.includes(path), path);
  for (const path of folders) assert.ok(permissions.deny.includes(edit(`${path}/**`)), path);
  for (const path of files) assert.ok(permissions.deny.includes(edit(path)), path);
});

test('the Edit tool cannot add instructions above the clones or change the settings of a clone', () => {
  const paths = [`${base}/CLAUDE.md`, `${base}/CLAUDE.local.md`, `${base}/.claude/**`, `${base}/.mcp.json`];
  for (const repo of repos) paths.push(`${repo}/.claude/**`, `${repo}/.mcp.json`, `${repo}/lefthook.yml`, `${repo}/lefthook-local.yml`);
  for (const path of paths) assert.ok(permissions.deny.includes(edit(path)), path);
});

test('a command can write only to pnpm folders, worktrees and git folders', () => {
  assert.deepEqual(sandbox.filesystem.allowWrite, [
    `${base}/.pnpm-store`,
    `${base}/.pnpm-cache`,
    `${base}/.pnpm-state`,
    `${base}/.factory-worktrees`,
    ...repos.map((repo) => `${repo}/.git`),
  ]);
});

test('the push hook knows the repos that it may run git in', () => {
  assert.deepEqual(env.REVIEW_REPOS.split(':'), repos.map((repo) => `${repo}/.git`));
});

test('other settings cannot add a host or open a hidden file', () => {
  assert.equal(sandbox.network.allowManagedDomainsOnly, true);
  assert.equal(sandbox.filesystem.allowManagedReadPathsOnly, true);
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

test('pnpm can create its lock file in the sandbox', () => {
  // pnpm puts the lock in XDG_RUNTIME_DIR, and /run/user/<id> is read only there.
  const [{ hooks: [hook] }] = hooks.SessionStart;
  assert.equal(hook.command, `echo 'export XDG_RUNTIME_DIR=${base}/.pnpm-state' >> "$CLAUDE_ENV_FILE"`);
  assert.ok(sandbox.filesystem.allowWrite.includes(`${base}/.pnpm-state`));
});

test('a process outside the sandbox does not look for files in a folder that the sandbox can write', () => {
  // "env" reaches hooks and MCP servers too, the file of the hook only Bash commands.
  assert.equal(env.XDG_RUNTIME_DIR, undefined);
});
