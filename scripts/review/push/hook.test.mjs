import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { check } from './hook.mjs';

// A repo with one commit on "GitHub" and one that is not pushed.
function repo() {
  const root = mkdtempSync(join(tmpdir(), 'push-'));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'feat/x');
  git('config', 'user.email', 't@example.com');
  git('config', 'user.name', 't');
  git('config', 'core.hooksPath', 'none');
  const commit = (text) => {
    writeFileSync(join(root, 'a.txt'), text);
    git('add', '.');
    git('commit', '-qm', text);
  };
  commit('one');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  commit('two');
  return { root, git, commit };
}

const input = (cwd, command = 'git push') => ({ cwd, tool_input: { command } });

// A fake model that records what it was asked.
function model(findings, standing = findings.map((_, i) => i)) {
  const calls = [];
  return {
    calls,
    review: (dir, diff) => (calls.push(diff), findings),
    verify: () => standing,
  };
}

const finding = { severity: 'high', file: 'a.txt', line: 1, text: 't' };

test('only the commits that are not on GitHub are reviewed', () => {
  const { root } = repo();
  const fake = model([]);
  assert.equal(check(input(root), fake).block, false);
  assert.match(fake.calls[0], /\+two/);
});

test('a commit is reviewed once', () => {
  const { root } = repo();
  const fake = model([{ ...finding, severity: 'low' }]);
  assert.equal(check(input(root), fake).block, true);
  assert.equal(check(input(root), fake).block, false);
  assert.equal(fake.calls.length, 1);
});

test('a new commit is reviewed again', () => {
  const { root, commit } = repo();
  const fake = model([{ ...finding, severity: 'medium' }]);
  check(input(root), fake);
  commit('three');
  assert.equal(check(input(root), fake).block, true);
  assert.equal(fake.calls.length, 2);
});

test('a high finding that the second run disproves does not block for good', () => {
  const { root } = repo();
  const fake = model([finding], []);
  assert.equal(check(input(root), fake).block, false);
});

test('nothing to send needs no review', () => {
  const { root, git } = repo();
  git('update-ref', 'refs/remotes/origin/feat/x', 'HEAD');
  const fake = model([finding]);
  assert.equal(check(input(root), fake).block, false);
  assert.equal(fake.calls.length, 0);
});

test('a review that cannot run lets the push pass with a warning', () => {
  const { root } = repo();
  const broken = { review: () => { throw new Error('usage limit'); } };
  const result = check(input(root), broken);
  assert.equal(result.block, false);
  assert.match(result.warning, /usage limit/);
});

test('the script blocks a push to main with exit code 2', () => {
  let error;
  try {
    execFileSync(process.execPath, [join(import.meta.dirname, 'hook.mjs')], {
      input: JSON.stringify(input('.', 'git push origin main')),
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch (caught) {
    error = caught;
  }
  assert.equal(error.status, 2);
  assert.match(String(error.stderr), /main/);
});
