// Makes the worktree of a ticket and runs its Claude session there, so the
// session gets the CLAUDE.md, hooks, skills and MCP servers of that repo.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { runProcess } from './process.mjs';
import { assertOwnGitFolder, assertTrusted } from './trust.mjs';

const nullable = { type: ['string', 'null'] };
const SCHEMA = {
  type: 'object',
  properties: {
    outcome: { enum: ['pr', 'stuck', 'question'] },
    pr: nullable,
    summary: { type: 'string' },
    decisions: { type: 'array', items: { type: 'string' } },
    howToCheck: { type: 'string' },
    question: nullable,
  },
  required: ['outcome', 'pr', 'summary', 'decisions', 'howToCheck', 'question'],
};

// A ticket only reads the design. These tools of the Figma server write, from
// https://developers.figma.com/docs/figma-mcp-server/tools-and-prompts/ (2026-12-31).
const FIGMA_WRITES = [
  'add_code_connect_map', 'create_branch', 'create_generative_plugin', 'create_new_file', 'create_shader',
  'generate_diagram', 'generate_figma_design', 'generate_image', 'generate_vector_illustration', 'html_to_figma',
  'save_file_version', 'send_code_connect_mappings', 'send_code_to_figma', 'send_feedback',
  'set_comment_resolved_state', 'update_generative_plugin', 'update_shader', 'upload_assets', 'use_figma',
  'weave_cancel_tool_run', 'weave_run_model', 'weave_run_tool', 'weave_upload_asset',
];

// "servers" come from .mcp.json files. Nothing else is loaded: no server of a
// plugin, of the user settings or of claude.ai.
export function sessionArgs(allowedMcp, servers, resume, platform = process.platform) {
  // A server with a command and a language server run outside the sandbox and can
  // load code from the node_modules of the worktree. Linux is the sandbox setup.
  const allowed = ([name, server]) => allowedMcp.includes(name) && !(platform === 'linux' && server.command);
  const mcpServers = Object.fromEntries(Object.entries(servers).filter(allowed));
  const settings = {
    disableClaudeAiConnectors: true,
    // It would stop and ask the user to write a part of the code.
    enabledPlugins: {
      'learning-output-style@claude-plugins-official': false,
      'typescript-lsp@claude-plugins-official': false,
      'pyright-lsp@claude-plugins-official': false,
    },
  };
  return [
    '-p',
    '--output-format', 'json',
    '--json-schema', JSON.stringify(SCHEMA),
    '--permission-mode', 'auto',
    '--permission-prompts', 'none',
    '--settings', JSON.stringify(settings),
    // Artifacts can publish pages outside GitHub.
    '--disallowedTools', ['mcp__claude-artifacts', ...FIGMA_WRITES.map((tool) => `mcp__figma__${tool}`)].join(','),
    '--strict-mcp-config',
    '--mcp-config', JSON.stringify({ mcpServers }),
    ...(resume ? ['--resume', resume] : []),
  ];
}

// Claude Code does not find Git Bash when it is started from inside Git Bash and
// Git is not in the default folder. Without it the push hook cannot run.
export function sessionEnv(env, gitExecPath) {
  // <git>/<mingw64 or ucrt64>/libexec/git-core
  const bash = resolve(gitExecPath, '..', '..', '..', 'bin', 'bash.exe');
  if (env.CLAUDE_CODE_GIT_BASH_PATH || !existsSync(bash)) return env;
  return { ...env, CLAUDE_CODE_GIT_BASH_PATH: bash };
}

// Only the session itself says "stuck". No result means the run cannot go on.
export function readResult(stdout, stderr = '') {
  let out = {};
  try {
    out = JSON.parse(stdout);
  } catch {
    // Handled below: there is no result.
  }
  const sessionId = out.session_id ?? null;
  if (!out.is_error && out.structured_output) return { ...out.structured_output, sessionId };
  const summary = out.result || stderr || stdout || 'Claude gave no result.';
  return stopped(summary, sessionId);
}

const stopped = (summary, sessionId) => ({
  outcome: 'stopped', pr: null, summary, decisions: [], howToCheck: '', question: null, sessionId,
});

// An existing worktree is kept: it can have work of a stopped run.
export function ensureWorktree(repo, dir, branch) {
  if (existsSync(dir)) return;
  const git = (...args) =>
    execFileSync('git', ['-C', repo, '-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8' });
  git('fetch', '-q', 'origin');
  git('worktree', 'add', '-q', '--detach', dir, `origin/${branch}`);
}

function mcpServers(dir) {
  const file = join(dir, '.mcp.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')).mcpServers ?? {}) : {};
}

export async function runTicket({ root, config, repoName, ref, stackOn, resume, answer, run = runProcess }) {
  const repo = config.repos.find((r) => r.name === repoName);
  if (!repo) throw new Error(`${repoName} is not in factory.json.`);
  const number = Number(ref.split('#')[1]);
  const dir = resolve(root, '..', '.factory-worktrees', `${repoName}-${number}`);
  try {
    assertOwnGitFolder(resolve(root, repo.path));
    ensureWorktree(resolve(root, repo.path), dir, stackOn ?? 'main');
    assertTrusted(resolve(root, repo.path), dir, resolve(root, '..', '.factory-mirrors', `${repoName}.git`));
  } catch (error) {
    return stopped(error.message, resume ?? null);
  }

  const prompt = resume
    ? `The user answers your question:\n\n${answer}\n\nGo on with the ticket.`
    : [
        readFileSync(join(import.meta.dirname, 'ticket-prompt.md'), 'utf8'),
        `Ticket: ${ref}`,
        `Base branch: ${stackOn ?? 'main'}`,
        `Tries: ${config.limits.tries}`,
        `Checks:\n${repo.checks.map((check) => `- ${check}`).join('\n')}`,
      ].join('\n\n');

  // github and context7 are defined in claude-kit, the others in the repo.
  // claude-kit wins: a ticket branch must not change where the token goes.
  const servers = { ...mcpServers(dir), ...mcpServers(root) };
  const session = await run('claude', sessionArgs(repo.mcp, servers, resume), {
    cwd: dir,
    env: sessionEnv(process.env, execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim()),
    input: prompt,
    // A hung session would block the queue. It ends as "stopped".
    timeout: config.limits.sessionMinutes * 60_000,
  });
  return readResult(session.stdout ?? '', session.error?.message ?? session.stderr);
}
