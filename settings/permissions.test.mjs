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
