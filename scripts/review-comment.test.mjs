import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  INLINE_MARKER,
  MARKER,
  commentableLines,
  findOwnComment,
  formatComment,
  planInline,
} from './review-comment.mjs';

const diff = [
  '--- a/a.ts',
  '+++ b/a.ts',
  '@@ -1,2 +1,3 @@',
  ' one',
  '+two',
  ' three',
].join('\n');
const finding = (line) => ({ severity: 'high', file: 'a.ts', line, text: 't' });
const old = (id, extra) => ({
  id,
  path: 'a.ts',
  line: 2,
  body: INLINE_MARKER,
  user: { login: 'github-actions[bot]' },
  ...extra,
});

test('formatComment starts with the marker and names the commit', () => {
  const body = formatComment({ summary: 'Fine.', findings: [] }, 'abc1234def');
  assert.ok(body.startsWith(MARKER));
  assert.match(body, /abc1234/);
  assert.match(body, /No problems found/);
});

test('formatComment lists high findings first with file and line', () => {
  const body = formatComment(
    {
      summary: 's',
      findings: [
        { severity: 'low', file: 'b.ts', text: 'small' },
        { severity: 'high', file: 'a.ts', line: 3, text: 'big' },
      ],
    },
    'abc1234',
  );
  assert.ok(body.indexOf('a.ts:3') < body.indexOf('b.ts'));
});

test('formatComment redacts Claude tokens', () => {
  const body = formatComment(
    { summary: 'sk-ant-oat01-AbC_d-9', findings: [] },
    'abc1234',
  );
  assert.doesNotMatch(body, /sk-ant-/);
  assert.match(body, /\[REDACTED\]/);
});

test('findOwnComment ignores the marker in comments of other users', () => {
  assert.equal(
    findOwnComment([{ id: 1, body: MARKER, user: { login: 'someone' } }]),
    null,
  );
  assert.equal(
    findOwnComment([
      { id: 2, body: `${MARKER}\nx`, user: { login: 'github-actions[bot]' } },
    ]),
    2,
  );
});

test('commentableLines returns the new-side lines of each hunk', () => {
  assert.deepEqual([...commentableLines(diff).get('a.ts')], [1, 2, 3]);
});

test('commentableLines skips removed lines and deleted files', () => {
  const lines = commentableLines(
    [
      '--- a/a.ts',
      '+++ b/a.ts',
      '@@ -5,2 +5 @@',
      '-gone',
      ' kept',
      '\\ No newline at end of file',
      '--- a/b.ts',
      '+++ /dev/null',
      '@@ -1 +0,0 @@',
      '-x',
    ].join('\n'),
  );
  assert.deepEqual([...lines.keys()], ['a.ts']);
  assert.deepEqual([...lines.get('a.ts')], [5]);
});

test('planInline posts only findings on lines in the diff', () => {
  const plan = planInline(
    [finding(2), finding(9)],
    [],
    commentableLines(diff),
  );
  assert.deepEqual(
    plan.toPost.map((c) => c.line),
    [2],
  );
  assert.ok(plan.toPost[0].body.startsWith(INLINE_MARKER));
});

test('planInline replaces old comments and keeps answered ones', () => {
  const lines = commentableLines(diff);
  assert.deepEqual(planInline([finding(2)], [old(1)], lines).toDelete, [1]);
  const reply = old(2, {
    body: 'why?',
    in_reply_to_id: 1,
    user: { login: 'owner' },
  });
  const plan = planInline([finding(2)], [old(1), reply], lines);
  assert.deepEqual(plan.toDelete, []);
  assert.deepEqual(plan.toPost, []);
});

test('planInline never deletes comments of other users', () => {
  const other = old(3, { user: { login: 'someone' } });
  assert.deepEqual(
    planInline([], [other], commentableLines(diff)).toDelete,
    [],
  );
});

test('the script fails with a message when the review output is empty', () => {
  const result = spawnSync(
    process.execPath,
    [join(import.meta.dirname, 'review-comment.mjs')],
    { env: { ...process.env, REVIEW_OUTPUT: '' }, encoding: 'utf8' },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No review output/);
});
