// Runs one program with a time limit. At the limit it ends the whole process
// tree: a shell command or a server that stays would still write in the worktree.
import { spawn, spawnSync } from 'node:child_process';

const windows = process.platform === 'win32';
// How long the output can still arrive after the program has ended.
const DRAIN_MS = 5000;

// The program must still run: the tree is found through it.
function killTree(pid) {
  if (windows) spawnSync('taskkill', ['/pid', String(pid), '/T', '/F']);
  else process.kill(-pid, 'SIGKILL');
}

export function runProcess(command, args, { cwd, env, input, timeout }) {
  return new Promise((done) => {
    // Outside Windows "detached" makes the process group that is killed.
    const child = spawn(command, args, { cwd, env, detached: !windows });
    const output = { stdout: '', stderr: '' };
    let error;
    let drain;
    const finish = () => {
      clearTimeout(limit);
      clearTimeout(drain);
      // A process that stays can hold the pipes open.
      child.stdout.destroy();
      child.stderr.destroy();
      done({ ...output, error });
    };
    const limit = setTimeout(() => {
      error = new Error(`spawn ${command} ETIMEDOUT`);
      killTree(child.pid);
      finish();
    }, timeout);

    for (const name of ['stdout', 'stderr']) {
      child[name].setEncoding('utf8');
      child[name].on('data', (text) => (output[name] += text));
    }
    child.on('error', (failed) => {
      error = failed;
      finish();
    });
    child.on('exit', () => {
      clearTimeout(limit);
      drain = setTimeout(finish, DRAIN_MS);
    });
    child.on('close', finish);
    // The program can end before it has read the input.
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}
