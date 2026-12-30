// PreToolUse hook: reviews what Claude is about to push.
// Exit code 2 blocks the command, and Claude reads the text on stderr.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { claude } from './claude.mjs';
import { readPush } from './command.mjs';
import { decide } from './decide.mjs';

const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const PASS = { block: false };

// Git Bash writes "/e/dir" for "e:/dir".
const fromShell = (dir) =>
  process.platform === 'win32' ? dir.replace(/^\/([a-z])(\/|$)/i, '$1:/') : dir;

function checkCommit(dir, git, source, model) {
  const sha = git('rev-parse', `${source}^{commit}`);
  // Commits that are on no remote, and "-<sha>" rows for where they start.
  const rows = git('rev-list', '--boundary', sha, '--not', '--remotes').split('\n').filter(Boolean);
  if (!rows.some((row) => !row.startsWith('-'))) return PASS;

  const folder = resolve(dir, git('rev-parse', '--git-common-dir'), 'claude-review');
  const cache = join(folder, `${sha}.json`);
  let saved = null;
  try {
    saved = JSON.parse(readFileSync(cache, 'utf8'));
  } catch {
    // Not reviewed yet.
  }

  let findings = saved?.findings;
  if (!findings) {
    const base = rows.find((row) => row.startsWith('-'))?.slice(1) ?? EMPTY_TREE;
    const diff = git('diff', base, sha);
    findings = model.review(dir, diff);
    const high = findings.filter((f) => f.severity === 'high');
    if (high.length > 0) {
      let standing = high.map((_, i) => i);
      try {
        standing = model.verify(dir, diff, high);
      } catch {
        // Not checked, so all of them stay.
      }
      findings = findings.filter((f) => f.severity !== 'high' || standing.includes(high.indexOf(f)));
    }
  }

  const result = decide(findings, saved?.state ?? null);
  mkdirSync(folder, { recursive: true });
  writeFileSync(cache, JSON.stringify({ state: result.state, findings }));
  return result;
}

export function check({ cwd, tool_input }, model = claude) {
  const push = readPush(tool_input?.command ?? '');
  if (!push) return PASS;
  if (push.refuse) return { block: true, message: push.refuse };

  try {
    const dir = resolve(cwd, fromShell(push.dir ?? '.'));
    const git = (...args) =>
      execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).trim();
    if (push.implicit && /^(main|master)$/.test(git('branch', '--show-current'))) {
      return { block: true, message: 'Do not push to main. Open a pull request.' };
    }
    for (const source of push.sources) {
      const result = checkCommit(dir, git, source, model);
      if (result.block) return result;
    }
    return PASS;
  } catch (error) {
    // CI still reviews the pull request, so a broken review does not stop work.
    return { block: false, warning: `Local review did not run: ${error.message}` };
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = check(JSON.parse(readFileSync(0, 'utf8')));
  if (result.block) {
    console.error(result.message);
    process.exitCode = 2;
  } else if (result.warning) {
    console.log(
      JSON.stringify({
        systemMessage: result.warning,
        hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: result.warning },
      }),
    );
  }
}
