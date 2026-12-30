import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { deny } = JSON.parse(
  readFileSync(join(import.meta.dirname, 'permissions.json'), 'utf8'),
).permissions;

// The matching of Bash rules: "*" is any text, and a single trailing " *"
// also matches the bare command.
function denied(command) {
  return deny.some((rule) => {
    const pattern = /^Bash\((.*)\)$/.exec(rule)?.[1];
    if (!pattern) return false;
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    const optional = pattern.endsWith(' *') && pattern.indexOf('*') === pattern.length - 1;
    const source = optional ? `${escaped.slice(0, -2)}( .*)?` : escaped.replaceAll('*', '.*');
    return new RegExp(`^${source.replaceAll('( .*)?', '( [\\s\\S]*)?')}$`).test(command);
  });
}

test('an ordinary push of a branch is allowed', () => {
  for (const command of ['git push', 'git push -u origin feat/x', 'git -C ../a push origin fix/follow-up']) {
    assert.equal(denied(command), false, command);
  }
});

test('force, delete and tag pushes are denied', () => {
  for (const command of [
    'git push --force',
    'git push origin feat/x --force-with-lease',
    'git push -f origin feat/x',
    'git push origin feat/x -f',
    'git push origin --delete old',
    'git push -d origin old',
    'git push --tags',
    'git push origin +feat/x',
    'git -C ../a push --force',
    'git -c a=b push origin --tags',
    'git -C ../a push -f',
    'git -c a=b push --tags',
  ]) {
    assert.equal(denied(command), true, command);
  }
});

test('the MCP tool that writes commits without a review is denied', () => {
  assert.ok(deny.includes('mcp__github__push_files'));
  assert.ok(deny.includes('mcp__plugin_dev-kit_github__push_files'));
});

test('mirror, prune, follow-tags and bundled force pushes are denied', () => {
  for (const command of [
    'git push --mirror',
    'git push origin --mirror',
    'git push --prune origin',
    'git push --follow-tags',
    'git push -uf origin feat/x',
    'git push -fu origin feat/x',
    'git -C ../a push --mirror',
    'git -c a=b push -uf origin feat/x',
  ]) {
    assert.equal(denied(command), true, command);
  }
});

test('every form of rebase is denied', () => {
  for (const command of [
    'git -C ../a rebase main',
    'git -c a=b rebase',
    'git pull --rebase',
    'git pull origin main --rebase',
    'git pull -r origin main',
    'git -C ../a pull --rebase',
    'git pull --rebase=true',
    'git pull --rebase=merges origin main',
    'git -c a=b pull --rebase=interactive',
    'git pull --rebase=i',
    'git pull origin main --rebase=yes',
    'git -c pull.rebase=true pull',
  ]) {
    assert.equal(denied(command), true, command);
  }
});

test('an ordinary pull and a branch with a similar name are allowed', () => {
  for (const command of ['git pull', 'git pull --no-rebase', 'git pull --ff-only origin main', 'git push -u origin feat/prune-mirror']) {
    assert.equal(denied(command), false, command);
  }
});

test('secret env files are denied, the example stays readable', () => {
  for (const name of ['.env.staging', '.env.test', '.env.prod', '.env.dev']) {
    assert.ok(deny.includes(`Read(${name})`), name);
  }
  assert.ok(!deny.includes('Read(.env.*)'));
});

test('terraform import and state are denied with -chdir too', () => {
  assert.equal(denied('terraform -chdir=infra import a b'), true);
  assert.equal(denied('terraform -chdir=infra state rm a'), true);
});

test('a recursive Remove-Item asks, also with the flag first', () => {
  const { ask } = JSON.parse(
    readFileSync(join(import.meta.dirname, 'permissions.json'), 'utf8'),
  ).permissions;
  assert.ok(ask.includes('PowerShell(Remove-Item -Recurse*)'));
});
