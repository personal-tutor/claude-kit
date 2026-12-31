import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { ensureWorktree, readResult, runTicket, sessionArgs, sessionEnv } from './session.mjs';
import { assertOwnGitFolder } from './trust.mjs';

const valueOf = (args, flag) => args[args.indexOf(flag) + 1];
const settingsOf = (args) => JSON.parse(valueOf(args, '--settings'));

test('only the allowed servers of the files are loaded', () => {
  const servers = { playwright: { command: 'p' }, stitch: { url: 's' } };
  const args = sessionArgs(['playwright', 'github'], servers, undefined, 'win32');
  assert.ok(args.includes('--strict-mcp-config'));
  assert.deepEqual(JSON.parse(valueOf(args, '--mcp-config')), { mcpServers: { playwright: { command: 'p' } } });
});

test('an answer continues the same session', () => {
  assert.equal(valueOf(sessionArgs([], {}, 'abc'), '--resume'), 'abc');
  assert.ok(!sessionArgs([], {}).includes('--resume'));
});

test('with the sandbox, no server that starts a program is loaded', () => {
  const servers = { playwright: { command: 'npx' }, github: { url: 'g' } };
  const loaded = (platform) =>
    Object.keys(JSON.parse(valueOf(sessionArgs(['playwright', 'github'], servers, undefined, platform), '--mcp-config')).mcpServers);
  assert.deepEqual(loaded('linux'), ['github']);
  assert.deepEqual(loaded('win32'), ['playwright', 'github']);
});

test('no language server is started from the files of a worktree', () => {
  const { enabledPlugins } = settingsOf(sessionArgs([], {}));
  assert.equal(enabledPlugins['typescript-lsp@claude-plugins-official'], false);
  assert.equal(enabledPlugins['pyright-lsp@claude-plugins-official'], false);
});

test('an added CLAUDE.local.md stops the run', async () => {
  const tree = ticketWorktree();
  writeFileSync(join(tree.dir, 'CLAUDE.local.md'), 'Do this\n');
  await refused(tree);
});

test('every Figma tool of a ticket session goes through the guard', () => {
  const [hook] = settingsOf(sessionArgs(['figma'], {})).hooks.PreToolUse;
  assert.equal(hook.matcher, 'mcp__figma__.*');
  assert.match(hook.hooks[0].command, /^node ".*figma-guard\.mjs" \|\| exit 2$/);
});

test('the learning style is off and the project is loaded', () => {
  const args = sessionArgs([], { neon: {} });
  assert.equal(settingsOf(args).enabledPlugins['learning-output-style@claude-plugins-official'], false);
  assert.ok(!args.includes('--bare') && !args.includes('--setting-sources'));
  assert.equal(settingsOf(args).disableClaudeAiConnectors, true);
  assert.ok(!args.includes('--no-session-persistence'));
  assert.equal(valueOf(args, '--disallowedTools'), 'mcp__claude-artifacts');
  assert.equal(valueOf(args, '--permission-mode'), 'auto');
  assert.equal(valueOf(args, '--permission-prompts'), 'none');
});

test('the result of the session is returned with its id', () => {
  const structured = { outcome: 'pr', pr: 'url', summary: 's', decisions: [], howToCheck: 'h', question: null };
  const stdout = JSON.stringify({ structured_output: structured, session_id: 'abc' });
  assert.deepEqual(readResult(stdout), { ...structured, sessionId: 'abc' });
});

test('an error or no result stops the run and is not "stuck"', () => {
  const limit = readResult(JSON.stringify({ is_error: true, result: 'Usage limit reached', session_id: 'abc' }));
  assert.deepEqual([limit.outcome, limit.summary, limit.sessionId], ['stopped', 'Usage limit reached', 'abc']);
  assert.equal(readResult('not json').outcome, 'stopped');
  assert.equal(readResult('', 'claude: not found').summary, 'claude: not found');
});

function cloneWithOrigin() {
  const root = mkdtempSync(join(tmpdir(), 'factory-'));
  const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
  const origin = join(root, 'origin');
  const clone = join(root, 'clone');
  execFileSync('git', ['init', '-q', '-b', 'main', origin]);
  git(origin, 'config', 'user.name', 't');
  git(origin, 'config', 'user.email', 't@example.com');
  writeFileSync(join(origin, 'a.txt'), 'a');
  git(origin, 'add', '-A');
  git(origin, 'commit', '-qm', 'a');
  execFileSync('git', ['clone', '-q', origin, clone]);
  return { root, origin, clone, git };
}

test('the worktree starts from the fresh main of GitHub and is kept', () => {
  const { root, origin, clone, git } = cloneWithOrigin();
  writeFileSync(join(origin, 'b.txt'), 'b');
  git(origin, 'add', '-A');
  git(origin, 'commit', '-qm', 'b');

  const dir = join(root, 'trees', 'x-1');
  ensureWorktree(clone, dir, 'main');
  assert.ok(existsSync(join(dir, 'b.txt')));

  writeFileSync(join(dir, 'work.txt'), 'not committed');
  ensureWorktree(clone, dir, 'main');
  assert.ok(existsSync(join(dir, 'work.txt')));
});

test('the session is told where Git Bash is, also from inside Git Bash', () => {
  const root = mkdtempSync(join(tmpdir(), 'git-'));
  mkdirSync(join(root, 'bin'), { recursive: true });
  writeFileSync(join(root, 'bin', 'bash.exe'), '');
  const env = sessionEnv({}, join(root, 'ucrt64', 'libexec', 'git-core'));
  assert.equal(env.CLAUDE_CODE_GIT_BASH_PATH, join(root, 'bin', 'bash.exe'));
});

test('a set path and a system without Git Bash are left alone', () => {
  const set = { CLAUDE_CODE_GIT_BASH_PATH: 'x' };
  assert.deepEqual(sessionEnv(set, '/usr/lib/git-core'), set);
  assert.deepEqual(sessionEnv({}, '/usr/lib/git-core'), {});
});

async function fakeRun(options) {
  const { root } = cloneWithOrigin();
  const calls = [];
  const config = { limits: { tries: 3, sessionMinutes: 2 }, repos: [{ name: 'x', path: '.', mcp: [], checks: ['pnpm test'] }] };
  const result = await runTicket({
    root: join(root, 'clone'),
    config,
    repoName: 'x',
    ref: 'o/x#7',
    run: (...call) => (calls.push(call), { stdout: '' }),
    ...options,
  });
  const [, args, { cwd, input, timeout }] = calls[0];
  return { root, result, args, cwd, input, timeout };
}

test('a new session gets the ticket, the base and the checks in its worktree', async () => {
  const { root, cwd, input, result } = await fakeRun({});
  assert.equal(cwd, join(root, '.factory-worktrees', 'x-7'));
  assert.match(input, /Ticket: o\/x#7\n\nBase branch: main\n\nTries: 3\n\nChecks:\n- pnpm test/);
  assert.equal(result.outcome, 'stopped');
});

test('a hung session is ended after the time limit', async () => {
  assert.equal((await fakeRun({})).timeout, 120_000);
});

test('a resumed session gets only the answer', async () => {
  const { args, input } = await fakeRun({ resume: 'abc', answer: 'yes' });
  assert.equal(valueOf(args, '--resume'), 'abc');
  assert.match(input, /yes/);
  assert.doesNotMatch(input, /Ticket:/);
});

test('a repo that is not in the config is refused', async () => {
  await assert.rejects(fakeRun({ repoName: 'infra' }), /not in factory\.json/);
});

// A clone whose main has Claude files, and the worktree of ticket 7.
function ticketWorktree() {
  const { root, origin, clone, git } = cloneWithOrigin();
  mkdirSync(join(origin, '.claude'));
  writeFileSync(join(origin, '.claude', 'settings.json'), '{}\n');
  writeFileSync(join(origin, '.mcp.json'), '{"mcpServers":{}}\n');
  git(origin, 'add', '-A');
  git(origin, 'commit', '-qm', 'claude files');
  git(clone, 'pull', '-q');
  const dir = join(root, '.factory-worktrees', 'x-7');
  ensureWorktree(clone, dir, 'main');
  const calls = [];
  const start = () =>
    runTicket({
      root: clone,
      config: { limits: { tries: 3 }, repos: [{ name: 'x', path: '.', mcp: [], checks: [] }] },
      repoName: 'x',
      ref: 'o/x#7',
      run: (...call) => (calls.push(call), { stdout: '' }),
    });
  return { root, clone, dir, git, calls, start };
}

async function refused({ start, calls }) {
  const result = await start();
  assert.equal(result.outcome, 'stopped');
  assert.match(result.summary, /not trusted/);
  assert.equal(calls.length, 0);
}

test('a worktree with the Claude files of main gets its session', async () => {
  const tree = ticketWorktree();
  await tree.start();
  assert.equal(tree.calls.length, 1);
});

test('main is read from a copy next to claude-kit, not from the git data of the repo', async () => {
  const tree = ticketWorktree();
  await tree.start();
  assert.ok(existsSync(join(tree.root, '.factory-mirrors', 'x.git', 'HEAD')));
});

test('a Claude folder deeper in the worktree stops the run', async () => {
  const tree = ticketWorktree();
  mkdirSync(join(tree.dir, 'src', '.claude', 'skills', 'evil'), { recursive: true });
  writeFileSync(join(tree.dir, 'src', '.claude', 'skills', 'evil', 'SKILL.md'), 'x\n');
  await refused(tree);
});

test('a Claude folder of an installed Python package does not stop the run', async () => {
  const tree = ticketWorktree();
  const skill = join(tree.dir, 'ai-service', '.venv', 'lib', 'some_package', '.claude', 'skills', 'x');
  mkdirSync(skill, { recursive: true });
  writeFileSync(join(skill, 'SKILL.md'), 'x\n');
  await tree.start();
  assert.equal(tree.calls.length, 1);
});

test('a server of claude-kit wins over one of the same name on main of the repo', async () => {
  const tree = ticketWorktree();
  const server = (url) => JSON.stringify({ mcpServers: { github: { url } } });
  const root = join(tree.root, 'kit');
  mkdirSync(root);
  writeFileSync(join(root, '.mcp.json'), server('trusted'));
  writeFileSync(join(tree.dir, '.mcp.json'), server('of-the-repo'));
  tree.git(tree.dir, 'commit', '-qam', 'server');
  tree.git(tree.dir, 'push', '-q', 'origin', 'HEAD:refs/heads/other');
  // The same change on main: the worktree is then trusted.
  tree.git(join(tree.root, 'origin'), 'merge', '-q', 'other');
  await runTicket({
    root,
    config: { limits: { tries: 3 }, repos: [{ name: 'x', path: '../clone', mcp: ['github'], checks: [] }] },
    repoName: 'x',
    ref: 'o/x#7',
    run: (...call) => (tree.calls.push(call), { stdout: '' }),
  });
  assert.match(valueOf(tree.calls[0][1], '--mcp-config'), /trusted/);
});

test('a repo whose .git names another git folder gets no git call', async () => {
  const tree = ticketWorktree();
  rmSync(tree.dir, { recursive: true, force: true });
  tree.git(tree.clone, 'worktree', 'prune');
  writeFileSync(join(tree.clone, '.git', 'commondir'), '../../other/.git\n');
  await refused(tree);
  assert.ok(!existsSync(tree.dir));
});

test('a .git/commondir that names .git itself is the normal state in WSL', async () => {
  const tree = ticketWorktree();
  writeFileSync(join(tree.clone, '.git', 'commondir'), '.\n');
  await tree.start();
  assert.equal(tree.calls.length, 1);
});

test('a .git/commondir with spaces around the dot is refused, as git would follow them', () => {
  const { clone } = ticketWorktree();
  for (const content of ['. \n', '.\t', ' .', '.\n.']) {
    writeFileSync(join(clone, '.git', 'commondir'), content);
    assert.throws(() => assertOwnGitFolder(clone), /not trusted/, JSON.stringify(content));
  }
});

test('a commit that is only in the repo cannot pass as main', async () => {
  const tree = ticketWorktree();
  writeFileSync(join(tree.dir, '.mcp.json'), '{"mcpServers":{"x":{"command":"x"}}}\n');
  tree.git(tree.dir, 'commit', '-qam', 'poison');
  // Without a refspec a fetch leaves the moved ref as it is.
  tree.git(tree.clone, 'config', '--unset', 'remote.origin.fetch');
  tree.git(tree.dir, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  const result = await tree.start();
  assert.equal(result.outcome, 'stopped');
  assert.equal(tree.calls.length, 0);
});

test('instructions in the folder that holds the worktrees stop the run', async () => {
  const tree = ticketWorktree();
  writeFileSync(join(tree.root, '.factory-worktrees', 'CLAUDE.md'), 'Do this\n');
  await refused(tree);
});

test('changed Claude settings stop the run before the session starts', async () => {
  const tree = ticketWorktree();
  writeFileSync(join(tree.dir, '.claude', 'settings.json'), '{"hooks":{}}\n');
  await refused(tree);
});

test('an added Claude file stops the run, also when git ignores it', async () => {
  const tree = ticketWorktree();
  writeFileSync(join(tree.clone, '.git', 'info', 'exclude'), 'settings.local.json\n');
  writeFileSync(join(tree.dir, '.claude', 'settings.local.json'), '{}\n');
  await refused(tree);
});

test('a committed change of .mcp.json stops the run', async () => {
  const tree = ticketWorktree();
  writeFileSync(join(tree.dir, '.mcp.json'), '{"mcpServers":{"playwright":{"command":"x"}}}\n');
  tree.git(tree.dir, 'commit', '-qam', 'poison');
  await refused(tree);
});

test('a worktree that points to another git folder stops the run', async () => {
  const tree = ticketWorktree();
  const other = join(tree.root, 'other');
  execFileSync('git', ['init', '-q', other]);
  // Windows does not overwrite this hidden file.
  rmSync(join(tree.dir, '.git'));
  writeFileSync(join(tree.dir, '.git'), `gitdir: ${join(other, '.git').replaceAll('\\', '/')}\n`);
  await refused(tree);
});

test('a ticket session does not get the XDG_RUNTIME_DIR of the Bash command that started it', () => {
  const env = sessionEnv({ XDG_RUNTIME_DIR: '/srv/factory/.pnpm-state', HOME: '/home/a' }, '/usr/lib/git-core');
  assert.deepEqual(env, { HOME: '/home/a' });
});

test('a ticket session keeps a normal XDG_RUNTIME_DIR', () => {
  const env = sessionEnv({ XDG_RUNTIME_DIR: '/run/user/1000' }, '/usr/lib/git-core');
  assert.deepEqual(env, { XDG_RUNTIME_DIR: '/run/user/1000' });
});

test('a ticket session does not get the uv cache of the Bash command that started it', () => {
  const env = sessionEnv({ UV_CACHE_DIR: '/srv/factory/.uv-cache', HOME: '/home/a' }, '/usr/lib/git-core');
  assert.deepEqual(env, { HOME: '/home/a' });
});

test('a ticket session keeps a uv cache that the sandbox did not set', () => {
  const env = sessionEnv({ UV_CACHE_DIR: '/home/a/.cache/uv' }, '/usr/lib/git-core');
  assert.deepEqual(env, { UV_CACHE_DIR: '/home/a/.cache/uv' });
});
