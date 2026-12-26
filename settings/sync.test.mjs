import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { sync } from './sync.mjs';

const template = {
  permissions: { deny: ['Bash(git push *)'], ask: ['Bash(gh *)'] },
};

function makeRepo(settings) {
  const root = mkdtempSync(join(tmpdir(), 'sync-'));
  mkdirSync(join(root, 'app', '.claude'), { recursive: true });
  const file = join(root, 'app', '.claude', 'settings.json');
  writeFileSync(file, JSON.stringify(settings));
  return { root, file, read: () => JSON.parse(readFileSync(file, 'utf8')) };
}

test('replaces shared keys and keeps the repo own settings', () => {
  const repo = makeRepo({
    permissions: { allow: ['Bash(npm test)'], deny: ['old'] },
    enabledPlugins: { 'a@b': true },
  });

  const changed = sync({ root: repo.root, repos: ['app'], template });

  assert.deepEqual(changed, ['app']);
  assert.deepEqual(repo.read(), {
    permissions: {
      allow: ['Bash(npm test)'],
      deny: ['Bash(git push *)'],
      ask: ['Bash(gh *)'],
    },
    enabledPlugins: { 'a@b': true },
  });
});

test('check mode reports a difference and writes nothing', () => {
  const repo = makeRepo({ permissions: { deny: ['old'] } });

  const changed = sync({ root: repo.root, repos: ['app'], template, check: true });

  assert.deepEqual(changed, ['app']);
  assert.deepEqual(repo.read(), { permissions: { deny: ['old'] } });
});

test('a repo that already matches is not reported', () => {
  const repo = makeRepo(template);

  assert.deepEqual(sync({ root: repo.root, repos: ['app'], template }), []);
});

test('a missing settings file is an error', () => {
  const repo = makeRepo(template);

  assert.throws(() => sync({ root: repo.root, repos: ['nope'], template }), /nope/);
});
