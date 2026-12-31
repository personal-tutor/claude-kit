// A session and the push hook start outside the sandbox, and code in the sandbox
// can write in a worktree. So the worktree is checked before a session reads it.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';

// What Claude Code runs or obeys: in the folder where it starts and, for skills, deeper.
// Known gap: CLAUDE.md is not checked, because a ticket can change it. A session
// that obeys a bad one has its shell commands in the sandbox, but it can still use
// the GitHub MCP server with the token, and the Edit tool.
const isClaudeFile = (path) => path === '.mcp.json' || /(^|\/)(\.claude(\/|$)|CLAUDE\.local\.md$)/.test(path);
// Installed packages can bring such files, and a session does not work in them.
const SKIPPED = new Set(['.git', 'node_modules', '.venv']);

const git = (dir, ...args) =>
  execFileSync('git', ['-C', dir, '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', ...args], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  }).trim();

const gitFolder = (dir) => realpathSync.native(resolve(dir, git(dir, 'rev-parse', '--git-common-dir')));

// The git data of the repo can be changed in the sandbox, so main is read from a
// copy that only this script writes.
function fetchMirror(repo, mirror) {
  const url = git(repo, 'remote', 'get-url', 'origin');
  if (!existsSync(mirror)) execFileSync('git', ['clone', '-q', '--bare', url, mirror], { encoding: 'utf8' });
  git(mirror, 'fetch', '-q', url, '+refs/heads/main:refs/heads/main');
}

function claudeFilesOnDisk(dir, folder = '') {
  return readdirSync(join(dir, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = folder ? `${folder}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return SKIPPED.has(entry.name) ? [] : claudeFilesOnDisk(dir, path);
    return isClaudeFile(path) ? [path] : [];
  });
}

// ".git/commondir" makes git read its config, which can start programs, from
// another folder. So this is checked before any git command in the repo. In WSL
// the file holds ".": it must exist so that the sandbox can protect it.
export function assertOwnGitFolder(repo) {
  const file = join(repo, '.git', 'commondir');
  // Git cuts only the line ends: a space or a tab would name another folder.
  if (existsSync(file) && !/^\.[\r\n]*$/.test(readFileSync(file, 'utf8'))) {
    throw new Error('The repo is not trusted: .git/commondir names another git folder.');
  }
}

export function assertTrusted(repo, dir, mirror) {
  if (gitFolder(dir) !== gitFolder(repo)) throw new Error('The worktree is not trusted: it uses another git folder.');
  // Claude Code also reads the folders above, and the sandbox can write in this one.
  if (['CLAUDE.md', 'CLAUDE.local.md', '.claude'].some((name) => existsSync(join(dir, '..', name)))) {
    throw new Error('The worktree is not trusted: the folder of the worktrees has Claude files.');
  }
  fetchMirror(repo, mirror);
  git(repo, 'fetch', '-q', 'origin');
  // The repo only names the last commit of the branch that is on main (an old
  // branch is fine), and the copy confirms it.
  const base = git(dir, 'merge-base', 'HEAD', 'refs/remotes/origin/main');
  git(mirror, 'merge-base', '--is-ancestor', base, 'main');
  const onMain = git(mirror, 'ls-tree', '-r', '-z', base)
    .split('\0')
    .filter(Boolean)
    .map((line) => line.split('\t'))
    .filter(([, path]) => isClaudeFile(path))
    .map(([meta, path]) => `${path} ${meta.split(' ')[2]}`);
  const onDisk = claudeFilesOnDisk(dir).map((path) => {
    // A link can point anywhere, so it never matches.
    const isFile = lstatSync(join(dir, path)).isFile();
    return `${path} ${isFile ? git(mirror, 'hash-object', `--path=${path}`, resolve(dir, path)) : 'link'}`;
  });
  if (onMain.sort().join('\n') !== onDisk.sort().join('\n')) {
    throw new Error('The worktree is not trusted: its Claude files differ from main.');
  }
}
