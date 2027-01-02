import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { parseTicket, pickNext } from './queue.mjs';

const body = (owner, depends) =>
  `**Owner:** ${owner}\n\n## Problem\n\nx #50\n\n## Depends on\n\n${depends}\n\n## Docs\n\nsee #60`;

const ticket = (number, more = {}) => ({
  ref: `o/r#${number}`,
  body: body('Claude', 'Nothing'),
  state: 'open',
  status: 'Ready',
  priority: null,
  parent: null,
  labels: [],
  author: 'owner',
  started: true,
  ...more,
});
const after = (refs) => ({ body: body('Claude', refs) });
const next = (tickets, limit = 4) => pickNext(tickets, limit).next;
const skippedRefs = (tickets) => pickNext(tickets, 4).skipped.map((s) => s.ref);

const full = body('Claude', 'https://github.com/o/a/issues/2, o/r#3 and #4.');
const three = { owner: 'Claude', blockers: ['o/a#2', 'o/r#3', 'o/r#4'] };

test('reads the owner and the blockers of the section only', () => {
  assert.deepEqual(parseTicket(full, 'o/r'), three);
});

test('"Nothing" means no blockers', () => {
  assert.deepEqual(parseTicket(body('me', 'Nothing.'), 'o/r'), { owner: 'me', blockers: [] });
});

test('"Nothing" as a list item means no blockers', () => {
  for (const depends of ['- Nothing', '* Nothing.', '+ Nothing']) {
    assert.deepEqual(parseTicket(body('Claude', depends), 'o/r').blockers, [], depends);
  }
});

test('a section that cannot be read gets its own skip reason', () => {
  for (const depends of ['The login work.', '- The login work.', '', '#4 and backend#2']) {
    const result = pickNext([ticket(1, after(depends))], 4);
    assert.equal(result.next, null, depends);
    assert.deepEqual(result.skipped, [{ ref: 'o/r#1', why: 'cannot read the "Depends on" section' }], depends);
  }
});

test('a ticket without the section is not taken', () => {
  const bare = ticket(1, { body: '**Owner:** Claude' });
  assert.equal(parseTicket(bare.body, 'o/r').blockers, null);
  assert.equal(next([bare]), null);
  assert.deepEqual(pickNext([bare], 4).skipped, [{ ref: 'o/r#1', why: 'no "Depends on" section' }]);
});

test('Windows line ends parse the same', () => {
  assert.deepEqual(parseTicket(full.replaceAll('\n', '\r\n'), 'o/r'), three);
});

test('a link in prose is a blocker', () => {
  const text = body('Claude', 'Start early with mocks, see #9.');
  assert.deepEqual(parseTicket(text, 'o/r').blockers, ['o/r#9']);
});

test('a ticket for a normal session is never taken', () => {
  const tickets = [ticket(1, { body: body('Ai-session', 'Nothing') })];
  assert.equal(parseTicket(tickets[0].body, 'o/r').owner, null);
  assert.equal(next(tickets), null);
});

test('a stuck ticket is never taken', () => {
  const tickets = [ticket(1, { labels: ['stuck'] })];
  assert.equal(next(tickets), null);
  assert.deepEqual(skippedRefs(tickets), ['o/r#1']);
});

test('a ticket of the user is never taken', () => {
  assert.equal(next([ticket(1, { body: body('me', 'Nothing') })]), null);
});

test('a blocker that is not on the board counts as open', () => {
  assert.equal(next([ticket(1, after('#99'))]), null);
});

test('two tickets that block each other are both skipped', () => {
  const tickets = [ticket(1, after('#2')), ticket(2, after('#1'))];
  assert.equal(next(tickets), null);
  assert.deepEqual(skippedRefs(tickets), ['o/r#1', 'o/r#2']);
});

test('a ticket in progress is resumed first', () => {
  const tickets = [ticket(1, { priority: 'Urgent' }), ticket(2, { status: 'In progress' })];
  assert.deepEqual(next(tickets), { ref: 'o/r#2', resume: true, stackOn: null });
});

const inReview = (number, parent = 'o/r#10') => ticket(number, { status: 'In review', parent });
const onFirst = (more) => ticket(2, { parent: 'o/r#10', ...after('#1'), ...more });

test('a resumed ticket keeps its base', () => {
  const tickets = [inReview(1), onFirst({ status: 'In progress' })];
  assert.deepEqual(next(tickets), { ref: 'o/r#2', resume: true, stackOn: 'o/r#1' });
});

test('a blocked ticket is not resumed', () => {
  const tickets = [ticket(1, { status: 'Backlog' }), onFirst({ status: 'In progress' }), ticket(3)];
  assert.equal(next(tickets).ref, 'o/r#3');
  assert.deepEqual(skippedRefs(tickets), ['o/r#2']);
});

test('a ticket stacks on a blocker of the same feature', () => {
  assert.equal(next([inReview(1), onFirst()]).stackOn, 'o/r#1');
});

test('no stack across repos', () => {
  const other = { ...inReview(1), ref: 'o/a#1' };
  assert.equal(next([other, onFirst(after('o/a#1'))]), null);
});

test('no stack across features', () => {
  assert.equal(next([inReview(1, 'o/r#11'), onFirst()]), null);
});

test('the run stops at the limit of waiting features', () => {
  const tickets = [1, 2, 3].map((n) => inReview(n, null)).concat(inReview(4), inReview(5), ticket(6));
  const result = pickNext(tickets, 4);
  assert.equal(result.next, null);
  assert.equal(result.waiting, 4);
});

test('a half finished feature does not wait', () => {
  assert.equal(pickNext([inReview(1), ticket(2, { parent: 'o/r#10' })], 4).waiting, 0);
});

test('with equal priority the ticket that unblocks more goes first', () => {
  const tickets = [ticket(1), ticket(2), ticket(3, after('#2')), ticket(4, after('#2'))];
  assert.equal(next(tickets).ref, 'o/r#2');
});

test('start.mjs next prints the result', () => {
  const dir = mkdtempSync(join(tmpdir(), 'factory-'));
  const file = join(dir, 'tickets.json');
  writeFileSync(join(dir, 'factory.json'), JSON.stringify({ limits: { waitingFeatures: 4 }, authors: ['owner'], repos: [{ name: 'r' }] }));
  writeFileSync(file, JSON.stringify([ticket(1, { ref: 'o/infra#1' }), ticket(2)]));
  const run = spawnSync(process.execPath, [join(import.meta.dirname, 'start.mjs'), 'next', file], {
    cwd: dir,
    encoding: 'utf8',
  });
  assert.equal(JSON.parse(run.stdout).next.ref, 'o/r#2');
});

test('the parent issue itself does not keep its feature open', () => {
  const parent = ticket(10, { status: 'Backlog', body: 'A feature.' });
  assert.equal(pickNext([parent, inReview(1)], 4).waiting, 1);
});

test('a short repo name is not silently lost', () => {
  assert.equal(parseTicket(body('Claude', '#4 and backend#2'), 'o/r').blockers, null);
});

test('a closed blocker of a repo outside the factory unblocks', () => {
  const outside = ticket(1, { ref: 'o/infra#1', state: 'closed', status: 'Done' });
  assert.equal(pickNext([outside, ticket(2, after('o/infra#1'))], 4, ['r']).next.ref, 'o/r#2');
});

test('a ticket of a repo outside the factory is not taken and not counted', () => {
  const tickets = [ticket(1, { ref: 'o/infra#1' }), ticket(2, { ref: 'o/infra#2', status: 'In review' })];
  const result = pickNext(tickets, 4, ['r']);
  assert.deepEqual([result.next, result.waiting], [null, 0]);
});

test('a ticket written by an outsider is never taken', () => {
  const tickets = [ticket(1, { author: 'stranger' })];
  const result = pickNext(tickets, 4, ['r'], ['owner']);
  assert.equal(result.next, null);
  assert.deepEqual(result.skipped, [{ ref: 'o/r#1', why: 'author is not allowed' }]);
});

test('a ticket in progress that the factory did not start is left alone', () => {
  const tickets = [ticket(1, { status: 'In progress', started: false }), ticket(2)];
  assert.equal(next(tickets).ref, 'o/r#2');
  assert.deepEqual(skippedRefs(tickets), ['o/r#1']);
});

test('tickets without a parent key are not one feature', () => {
  const first = ticket(1, { status: 'In review' });
  const second = ticket(2, after('#1'));
  delete first.parent;
  delete second.parent;
  assert.equal(next([first, second]), null);
});
