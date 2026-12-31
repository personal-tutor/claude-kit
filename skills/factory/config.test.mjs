import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { parseTicket } from './queue.mjs';

const root = join(import.meta.dirname, '..', '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const config = () => JSON.parse(read('factory.json'));
const example = (name) =>
  parseTicket(read(`skills/writing-tickets/${name}`), 'personal-tutor/personal-ai-tutor-frontend');

test('infrastructure is not part of the factory', () => {
  assert.ok(!config().repos.some((r) => r.name.includes('infrastructure')));
});

test('claude-kit is not part of the factory: the WSL token cannot write there', () => {
  assert.ok(!config().repos.some((r) => r.name === 'claude-kit'));
});

test('frontend tickets can read the design in Figma', () => {
  const frontend = config().repos.find((r) => r.name === 'personal-ai-tutor-frontend');
  assert.ok(frontend.mcp.includes('figma'));
});

test('the limits are the agreed ones', () => {
  assert.deepEqual(config().limits, { waitingFeatures: 4, tries: 3, drafts: 5, sessionMinutes: 120 });
});

test('the ticket examples can be read by the queue', () => {
  assert.deepEqual(example('example-ai.md'), { owner: 'me', blockers: [] });
  assert.deepEqual(example('example-frontend.md'), {
    owner: 'Claude',
    blockers: ['personal-tutor/personal-ai-tutor-backend#2'],
  });
});
