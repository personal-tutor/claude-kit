import assert from 'node:assert/strict';
import { test } from 'node:test';

import { commentableLines } from './diff.mjs';

test('commentableLines returns the new-side lines of each hunk', () => {
  const diff = ['--- a/a.ts', '+++ b/a.ts', '@@ -1,2 +1,3 @@', ' one', '+two', ' three'];
  assert.deepEqual([...commentableLines(diff.join('\n')).get('a.ts')], [1, 2, 3]);
});

test('commentableLines skips removed lines and deleted files', () => {
  const diff = [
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
  ];
  const lines = commentableLines(diff.join('\n'));
  assert.deepEqual([...lines.keys()], ['a.ts']);
  assert.deepEqual([...lines.get('a.ts')], [5]);
});
