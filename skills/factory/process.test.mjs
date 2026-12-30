import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';

import { runProcess } from './process.mjs';

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const node = (code, options) =>
  runProcess(process.execPath, ['-e', code], { cwd: tmpdir(), env: process.env, input: '', timeout: 60_000, ...options });

// A program that starts a child of its own, writes its id to a file and goes on.
// "detached" on Windows: else Node ends the child together with its parent, which
// Git Bash does not do.
const withChild = (file, after, stdio) => `
  const child = require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { stdio: '${stdio}', detached: ${process.platform === 'win32'} });
  require('fs').writeFileSync(${JSON.stringify(file)}, String(child.pid));
  ${after}
`;

const pidFile = () => join(mkdtempSync(join(tmpdir(), 'process-')), 'pid');

test('the input goes in and the output comes back', async () => {
  const run = await node('process.stdin.pipe(process.stdout); process.stderr.write("e")', { input: 'text ї' });
  assert.deepEqual(run, { stdout: 'text ї', stderr: 'e', error: undefined });
});

test('a program that cannot start gives an error', async () => {
  const run = await runProcess('no-such-program-here', [], { input: 'x', timeout: 60_000 });
  assert.match(run.error.message, /ENOENT/);
});

test('the time limit ends the whole process tree', async () => {
  const file = pidFile();
  const run = await node(withChild(file, 'setTimeout(() => {}, 30000);', 'inherit'), { timeout: 3000 });
  assert.match(run.error.message, /ETIMEDOUT/);
  const pid = Number(readFileSync(file, 'utf8'));
  for (let i = 0; i < 50 && alive(pid); i += 1) await sleep(100);
  assert.equal(alive(pid), false);
});

test('a child that stays after the end does not hold the run', async () => {
  const file = pidFile();
  const run = await node(withChild(file, 'child.unref(); process.stdout.write("done");', 'inherit'));
  assert.deepEqual([run.stdout, run.error], ['done', undefined]);
  process.kill(Number(readFileSync(file, 'utf8')));
});

test('a signal to the factory also ends the process tree', async () => {
  const file = pidFile();
  const session = withChild(file, 'setTimeout(() => {}, 30000);', 'ignore');
  // A factory of its own, because it exits on the signal.
  const factory = `
    import { existsSync, readFileSync } from 'node:fs';
    import { runProcess } from ${JSON.stringify(new URL('./process.mjs', import.meta.url).href)};
    runProcess(process.execPath, ['-e', ${JSON.stringify(session)}], { env: process.env, input: '', timeout: 30000 });
    const ready = () => existsSync(${JSON.stringify(file)}) && readFileSync(${JSON.stringify(file)}, 'utf8');
    setInterval(() => ready() && process.emit('SIGINT'), 100);
  `;
  const ended = await runProcess(process.execPath, ['--input-type=module', '-e', factory], { env: process.env, input: '', timeout: 20_000 });
  assert.equal(ended.error, undefined);
  const pid = Number(readFileSync(file, 'utf8'));
  for (let i = 0; i < 50 && alive(pid); i += 1) await sleep(100);
  assert.equal(alive(pid), false);
});
