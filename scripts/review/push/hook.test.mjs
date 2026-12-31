import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { check, expandHome } from './hook.mjs';

// The WSL settings set it, and these tests use their own repos.
delete process.env.REVIEW_REPOS;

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

test('changes merged from main are not reviewed', () => {
  const { root, git, commit } = repo();
  git('update-ref', 'refs/remotes/origin/feat/x', 'HEAD');
  git('switch', '-q', '-c', 'other', 'HEAD~1');
  writeFileSync(join(root, 'b.txt'), 'from-main');
  git('add', '.');
  git('commit', '-qm', 'main work');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('switch', '-q', 'feat/x');
  git('merge', '-q', '--no-edit', 'other');
  commit('mine');
  const fake = model([]);
  check(input(root), fake);
  assert.match(fake.calls[0], /\+mine/);
  assert.doesNotMatch(fake.calls[0], /from-main/);
});

test('the reviewer reads the pushed commit, not the working tree', () => {
  const { root } = repo();
  writeFileSync(join(root, 'a.txt'), 'not committed');
  let seen;
  check(input(root), {
    review: (dir) => ((seen = readFileSync(join(dir, 'a.txt'), 'utf8')), []),
  });
  assert.equal(seen, 'two');
});

test('a high finding is checked again when the check could not run', () => {
  const { root } = repo();
  const fake = model([finding]);
  fake.verify = () => {
    throw new Error('timeout');
  };
  assert.equal(check(input(root), fake).block, true);
  fake.verify = () => [];
  assert.equal(check(input(root), fake).block, false);
});

test('a checkout that cannot be removed does not lose the findings', () => {
  const { root, git } = repo();
  const fake = model([finding]);
  // A locked worktree refuses "remove --force".
  fake.review = (dir) => (git('worktree', 'lock', dir), [finding]);
  assert.equal(check(input(root), fake).block, true);
});

test('expandHome replaces the tilde', () => {
  assert.equal(expandHome('~/repo'), `${homedir()}/repo`);
  assert.equal(expandHome('a~b'), 'a~b');
});

test('the fourth round in a row passes, and the count starts again', () => {
  const { root, commit } = repo();
  const fake = model([{ ...finding, severity: 'low' }]);
  const push = (text) => (commit(text), check(input(root), fake));
  assert.deepEqual(['a', 'b', 'c'].map((t) => push(t).block), [true, true, true]);
  const fourth = push('d');
  assert.equal(fourth.block, false);
  assert.match(fourth.warning, /a\.txt/);
  assert.equal(push('e').block, true);
});

test('a push without a branch name has no round limit', () => {
  const { root, git, commit } = repo();
  git('switch', '-q', '--detach');
  const fake = model([{ ...finding, severity: 'low' }]);
  const push = (text) => (commit(text), check(input(root), fake));
  assert.deepEqual(['a', 'b', 'c', 'd'].map((t) => push(t).block), [true, true, true, true]);
});

test('a push of a tag by its name is blocked', () => {
  const { root, git } = repo();
  git('tag', 'v1');
  for (const name of ['v1', 'tags/v1']) {
    assert.match(check(input(root, `git push origin ${name}`), model([])).message ?? '', /tag/i, name);
  }
  const result = check(input(root, 'git push origin v1'), model([]));
  assert.equal(result.block, true);
  assert.match(result.message, /tag/i);
});

test('a name that git does not know is blocked, not passed', () => {
  const { root } = repo();
  const result = check(input(root, 'git push origin no-such-name'), model([]));
  assert.equal(result.block, true);
  assert.match(result.message, /no-such-name/);
});

test('with a list of repos, a push from another repo is blocked before git runs a hook', () => {
  const known = repo();
  const other = repo();
  const fake = model([]);
  const env = { REVIEW_REPOS: join(known.root, '.git') };

  const result = check(input(other.root), fake, env);

  assert.equal(result.block, true);
  assert.match(result.message, /not a repo of the factory/);
  assert.equal(fake.calls.length, 0);
  assert.equal(check(input(known.root), fake, env).block, false);
});

test('a broken round counter counts as 0', () => {
  const { root } = repo();
  const folder = join(root, '.git', 'claude-review');
  const counter = join(folder, 'rounds-feat%2Fx');
  mkdirSync(folder);
  writeFileSync(counter, 'broken');
  assert.equal(check(input(root), model([{ ...finding, severity: 'low' }])).block, true);
  assert.equal(readFileSync(counter, 'utf8'), '1');
});

test('with a list of repos, a folder that cannot be checked is blocked', () => {
  const known = repo();
  const env = { REVIEW_REPOS: join(known.root, '.git') };

  const result = check(input(known.root, 'cd later && git push origin x'), model([]), env);

  assert.equal(result.block, true);
  assert.match(result.message, /not a repo of the factory/);
});
