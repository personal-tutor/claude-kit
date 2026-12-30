import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MARKER, INLINE_MARKER } from './format.mjs';
import { findOwnComment, planInline } from './plan.mjs';

const bot = { login: 'github-actions[bot]' };
const lines = new Map([['a.ts', new Set([1, 2, 3])]]);
const finding = (line) => ({ severity: 'high', file: 'a.ts', line, text: 't' });
const old = (id, extra) => ({
  id,
  path: 'a.ts',
  line: 2,
  body: INLINE_MARKER,
  user: bot,
  ...extra,
});

test('findOwnComment ignores the marker in comments of other users', () => {
  assert.equal(findOwnComment([{ id: 1, body: MARKER, user: { login: 'x' } }]), null);
  assert.equal(findOwnComment([{ id: 2, body: `${MARKER}\nx`, user: bot }]), 2);
});

test('planInline posts only findings on lines in the diff', () => {
  const plan = planInline([finding(2), finding(9)], [], lines);
  assert.deepEqual(plan.toPost.map((c) => c.line), [2]);
  assert.ok(plan.toPost[0].body.startsWith(INLINE_MARKER));
});

test('planInline replaces old comments and keeps answered ones', () => {
  assert.deepEqual(planInline([finding(2)], [old(1)], lines).toDelete, [1]);
  const reply = old(2, { body: 'why?', in_reply_to_id: 1, user: { login: 'owner' } });
  const plan = planInline([finding(2)], [old(1), reply], lines);
  assert.deepEqual(plan.toDelete, []);
  assert.deepEqual(plan.toPost, []);
});

test('planInline never deletes comments of other users', () => {
  const other = old(3, { user: { login: 'someone' } });
  assert.deepEqual(planInline([], [other], lines).toDelete, []);
});

test('a comment of a deleted account is skipped', () => {
  const ghost = old(4, { user: null });
  assert.equal(findOwnComment([ghost]), null);
  assert.deepEqual(planInline([], [ghost], lines).toDelete, []);
});
