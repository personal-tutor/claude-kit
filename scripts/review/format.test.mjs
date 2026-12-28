import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MARKER, formatComment } from './format.mjs';

test('formatComment starts with the marker and names the commit', () => {
  const body = formatComment({ summary: 'Fine.', findings: [] }, 'abc1234def');
  assert.ok(body.startsWith(MARKER));
  assert.match(body, /abc1234/);
  assert.match(body, /No problems found/);
});

test('formatComment lists high findings first with file and line', () => {
  const findings = [
    { severity: 'low', file: 'b.ts', text: 'small' },
    { severity: 'high', file: 'a.ts', line: 3, text: 'big' },
  ];
  const body = formatComment({ summary: 's', findings }, 'abc1234');
  assert.ok(body.indexOf('a.ts:3') < body.indexOf('b.ts'));
});

test('formatComment redacts tokens', () => {
  const body = formatComment({ summary: 'sk-ant-x', findings: [] }, 'abc1234');
  assert.match(body, /\[REDACTED\]/);
});
