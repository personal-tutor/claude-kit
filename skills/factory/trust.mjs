// A session and the push hook start outside the sandbox, and code in the sandbox
// can write in a worktree. So the worktree is checked before a session reads it.
import { execFileSync } from 'node:child_process';
import { lstatSync, readdirSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';

// What Claude Code runs or obeys when it starts in a folder.
const CLAUDE_FILES = ['.claude', '.mcp.json', 'CLAUDE.local.md'];

const git = (dir, ...args) =>
  execFileSync(
    'git',
    ['-C', dir, '--no-replace-objects', '-c', 'advice.graftFileDeprecated=false', '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', ...args],
    { encoding: 'utf8', env: { ...process.env, GIT_GRAFT_FILE: '/dev/null' } },
  ).trim();

const gitFolder = (dir) => realpathSync.native(resolve(dir, git(dir, 'rev-parse', '--git-common-dir')));

function filesOnDisk(dir, path) {
  const stat = lstatSync(join(dir, path), { throwIfNoEntry: false });
  if (!stat) return [];
  if (stat.isDirectory()) return readdirSync(join(dir, path)).flatMap((name) => filesOnDisk(dir, `${path}/${name}`));
  // A link can point anywhere, so it never matches.
  return [[path, stat.isFile() ? git(dir, 'hash-object', `--path=${path}`, path) : 'link']];
}

export function assertTrusted(repo, dir) {
  if (gitFolder(dir) !== gitFolder(repo)) throw new Error('The worktree is not trusted: it uses another git folder.');
  git(repo, 'fetch', '-q', 'origin');
  // The last commit of the branch that is on main: an old branch is fine.
  const base = git(dir, 'merge-base', 'HEAD', 'refs/remotes/origin/main');
  const onMain = git(dir, 'ls-tree', '-r', '-z', base, '--', ...CLAUDE_FILES)
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const [meta, path] = line.split('\t');
      return `${path} ${meta.split(' ')[2]}`;
    });
  const onDisk = CLAUDE_FILES.flatMap((path) => filesOnDisk(dir, path)).map(([path, sha]) => `${path} ${sha}`);
  if (onMain.sort().join('\n') !== onDisk.sort().join('\n')) {
    throw new Error(`The worktree is not trusted: ${CLAUDE_FILES.join(' or ')} differs from main.`);
  }
}
