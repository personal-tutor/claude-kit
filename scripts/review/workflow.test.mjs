import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const read = (path) =>
  readFileSync(join(import.meta.dirname, '..', '..', path), 'utf8');
const workflow = read('.github/workflows/claude-review.yml');

test('the model can use only the allowed tools and no project MCP servers', () => {
  assert.match(workflow, /--permission-mode dontAsk/);
  assert.match(workflow, /--strict-mcp-config/);
});

test('the review job reads the head commit, the same one the comments use', () => {
  assert.match(workflow, /ref: \$\{\{ github\.event\.pull_request\.head\.sha \}\}/);
});

test('a failed review prints the reason', () => {
  assert.match(workflow, /if: failure\(\)/);
  assert.match(workflow, /review\/error\.mjs/);
});

test('release tags of the review cannot be moved', () => {
  assert.match(read('github/rulesets/tags.json'), /refs\/tags\/review-v\*/);
});

test('the release steps change kit_ref before the tag', () => {
  const readme = read('README.md');
  const release = readme.slice(readme.indexOf('To release a change'));
  assert.ok(release.indexOf('kit_ref') < release.indexOf('create the tag'));
});

test('the prompt asks for line numbers of the file, not of the diff', () => {
  assert.match(workflow, /line number in the file itself, not in pr\.diff/);
});

test('the model cannot read outside the repo or inside .git', () => {
  assert.match(workflow, /"blockReadsOutsideWorkingDirectories": true/);
  assert.match(workflow, /"Read\(\.\/\*\*\/\.git\/\*\*\)"/);
});

test('the prompt asks for paths relative to the repository root', () => {
  assert.match(workflow, /path relative to the repository root, as in pr\.diff/);
});

test('this repo calls the released review, not a branch', () => {
  const caller = read('.github/workflows/review.yml');
  assert.match(caller, /claude-review\.yml@review-v\d+\s/);
  assert.doesNotMatch(caller, /kit_ref/);
});

test('the caller passes only the Claude token', () => {
  const caller = read('.github/workflows/review.yml');
  assert.doesNotMatch(caller, /secrets: inherit/);
  assert.match(caller, /CLAUDE_CODE_OAUTH_TOKEN: \$\{\{ secrets\.CLAUDE_CODE_OAUTH_TOKEN \}\}/);
});

test('the shared workflow declares the secret that it takes', () => {
  assert.match(workflow, /\n    secrets:\r?\n      CLAUDE_CODE_OAUTH_TOKEN:/);
});

test('the CI review uses the strongest model', () => {
  assert.match(workflow, /--model opus/);
});

test('the workflow and its caller are on the same release', () => {
  const release = workflow.match(/default: (review-v\d+)/)[1];
  assert.match(read('.github/workflows/review.yml'), new RegExp(`@${release}\\s`));
});

test('the CI review has a fixed effort', () => {
  assert.match(workflow, /--effort high/);
});

test('a high finding turns the check red after the comments are posted', () => {
  const gate = workflow.indexOf('review/gate.mjs');
  assert.ok(gate > workflow.indexOf('review/post.mjs'));
});

test('the ruleset requires both review jobs', () => {
  const { rules } = JSON.parse(read('github/rulesets/claude-review.json'));
  const required = rules[0].parameters.required_status_checks.map((check) => check.context);
  // A failed "Review" skips "Comment", and a skipped job counts as passed.
  assert.deepEqual(required, ['review / Review', 'review / Comment']);
});
