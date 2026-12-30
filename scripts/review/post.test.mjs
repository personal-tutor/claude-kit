import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { INLINE_MARKER } from './format.mjs';
import { publish } from './post.mjs';

const diffFile = join(mkdtempSync(join(tmpdir(), 'review-')), 'pr.diff');
writeFileSync(diffFile, '--- a/a.ts\n+++ b/a.ts\n@@ -1 +1,2 @@\n one\n+two\n');

const env = {
  REVIEW_OUTPUT: JSON.stringify({
    summary: 's',
    findings: [{ severity: 'low', file: 'a.ts', line: 2, text: 't' }],
  }),
  DIFF_FILE: diffFile,
  REPO: 'o/r',
  PR_NUMBER: '1',
  HEAD_SHA: 'abc1234',
};

// A fake GitHub with one old inline comment. It records every write.
function fakeApi({ failInline = false } = {}) {
  const calls = [];
  return {
    calls,
    list: (path) =>
      path.includes('/pulls/')
        ? [{ id: 7, path: 'a.ts', line: 1, body: INLINE_MARKER, user: { login: 'github-actions[bot]' } }]
        : [],
    send: (method, path) => {
      if (failInline && path.includes('/pulls/')) throw new Error('422');
      calls.push(`${method} ${path}`);
    },
  };
}

test('publish deletes old inline comments only after the new ones are posted', () => {
  const api = fakeApi();
  publish(env, api);
  assert.deepEqual(api.calls, [
    'POST repos/o/r/issues/1/comments',
    'POST repos/o/r/pulls/1/comments',
    'DELETE repos/o/r/pulls/comments/7',
  ]);
});

test('publish keeps old inline comments when a new one is refused', () => {
  const api = fakeApi({ failInline: true });
  assert.throws(() => publish(env, api), /422/);
  assert.ok(!api.calls.some((call) => call.startsWith('DELETE')));
});

test('the script fails with a message when the review output is empty', () => {
  const result = spawnSync(process.execPath, [join(import.meta.dirname, 'post.mjs')], {
    env: { ...process.env, REVIEW_OUTPUT: '' },
    encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No review output/);
});

test('publish posts the other inline comments when one is refused', () => {
  const api = fakeApi();
  const send = api.send;
  api.send = (method, path, body) => {
    if (body?.line === 1) throw new Error('422');
    send(method, path, body);
  };
  const findings = [1, 2].map((line) => ({ severity: 'low', file: 'a.ts', line, text: 't' }));
  const two = { ...env, REVIEW_OUTPUT: JSON.stringify({ summary: 's', findings }) };
  assert.throws(() => publish(two, api), /422/);
  assert.deepEqual(api.calls, [
    'POST repos/o/r/issues/1/comments',
    'POST repos/o/r/pulls/1/comments',
  ]);
});
