import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readPush } from './command.mjs';

test('readPush ignores commands without a push', () => {
  for (const command of ['git status', 'echo "git push"', 'git commit -m "docs: git push"']) {
    assert.equal(readPush(command), null, command);
  }
});

test('readPush reads the folder and the branch', () => {
  assert.deepEqual(readPush('git push'), { dir: null, sources: ['HEAD'], implicit: true });
  assert.deepEqual(readPush('git -C ../a push -u origin feat/x'), { dir: '../a', sources: ['feat/x'], implicit: false });
  assert.deepEqual(readPush('cd "/e/my repo" && git push origin v1'), { dir: '/e/my repo', sources: ['v1'], implicit: false });
  assert.deepEqual(readPush('timeout 120 git push origin HEAD:feat/y 2>&1 | tail -3'), { dir: null, sources: ['HEAD'], implicit: false });
});

test('readPush refuses a push to main', () => {
  for (const command of ['git push origin main', 'git push origin HEAD:master', 'git push origin :main']) {
    assert.match(readPush(command).refuse, /main/, command);
  }
});

test('readPush refuses what it cannot review', () => {
  assert.match(readPush('git commit -am x && git push').refuse, /own command/);
  assert.match(readPush('git -C "../$r" push').refuse, /literal/);
  assert.match(readPush('git push --all').refuse, /one branch/);
});

test('readPush refuses force, delete and tag pushes', () => {
  const cases = {
    force: ['git push -f', 'git push -uf origin x', 'git push --force-with-lease origin x', 'git push origin +x'],
    delete: ['git push origin --delete old', 'git push -ud origin x', 'git push origin :old', 'git push --prune origin'],
    tag: ['git push --tags', 'git push --follow-tags', 'git push origin refs/tags/v1', 'git push origin tag v1'],
  };
  for (const [word, commands] of Object.entries(cases)) {
    for (const command of commands) {
      assert.match(readPush(command)?.refuse ?? '', new RegExp(word, 'i'), command);
    }
  }
});

test('readPush marks HEAD as the current branch', () => {
  assert.equal(readPush('git push origin HEAD').implicit, true);
  assert.equal(readPush('git push -u origin @').implicit, true);
  assert.equal(readPush('git push origin HEAD:feat/y').implicit, false);
});

test('readPush refuses two pushes or two branches at once', () => {
  assert.match(readPush('git push origin feat/a && git push origin main').refuse, /one/i);
  assert.match(readPush('git push origin feat/a feat/b').refuse, /one branch/i);
});

test('readPush does not read the target of a redirect', () => {
  for (const command of ['git push origin > /dev/null', 'git push origin 2>$null', 'git push origin 2>&1']) {
    assert.deepEqual(readPush(command).sources, ['HEAD'], command);
  }
});

test('readPush joins folders', () => {
  assert.equal(readPush('cd /e/work && cd repo && git push').dir, '/e/work/repo');
  assert.equal(readPush('cd /e/work && git -C repo push').dir, '/e/work/repo');
  assert.equal(readPush('cd a && git -C /e/b push').dir, '/e/b');
});

test('readPush sees a push after other git options', () => {
  assert.match(readPush('git --no-pager push origin main').refuse, /main/);
  assert.match(readPush('git --git-dir x/.git push origin main').refuse, /main/);
});

test('readPush joins continued lines', () => {
  assert.match(readPush('git push \\\n  origin main').refuse, /main/);
  assert.match(readPush('git push `\n  origin main').refuse, /main/);
});

test('readPush skips the options of cd and follows pushd', () => {
  assert.equal(readPush('Set-Location -Path ../repo; git push').dir, '../repo');
  assert.equal(readPush('cd -- repo && git push').dir, 'repo');
  assert.equal(readPush('pushd repo && git push').dir, 'repo');
  assert.equal(readPush('Push-Location repo; git push').dir, 'repo');
});

test('readPush skips the value of a push option', () => {
  assert.deepEqual(readPush('git push -o ci.skip origin').sources, ['HEAD']);
  assert.deepEqual(readPush('git push --push-option ci.skip origin feat/x').sources, ['feat/x']);
});

test('readPush refuses a tag made in the same command', () => {
  assert.match(readPush('git tag v1 && git push origin v1').refuse, /own command/);
});
