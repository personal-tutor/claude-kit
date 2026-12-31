// PreToolUse hook: reviews what Claude is about to push.
// Exit code 2 blocks the command, and Claude reads the text on stderr.
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { claude } from './claude.mjs';
import { readPush } from './command.mjs';
import { decide } from './decide.mjs';

const PASS = { block: false };

// Git Bash writes "/e/dir" for "e:/dir".
const fromShell = (dir) =>
  process.platform === 'win32' ? dir.replace(/^\/([a-z])(\/|$)/i, '$1:/') : dir;

export const expandHome = (dir) => dir.replace(/^~(?=\/|$)/, homedir());

// The reviewer gets its own checkout of the commit: the working tree of the
// session can be on another branch or have changes that are not pushed.
function withCheckout(git, sha, run) {
  const parent = mkdtempSync(join(tmpdir(), 'review-'));
  const dir = join(parent, 'repo');
  git('worktree', 'add', '-q', '--detach', dir, sha);
  try {
    return run(dir);
  } finally {
    try {
      git('worktree', 'remove', '--force', dir);
      rmSync(parent, { recursive: true, force: true });
    } catch {
      // A locked file must not replace the result of the review.
    }
  }
}

function review(dir, diff, model) {
  const findings = model.review(dir, diff);
  const high = findings.filter((f) => f.severity === 'high');
  if (high.length === 0) return { findings, checked: true };
  let standing = high.map((_, i) => i);
  let checked = true;
  try {
    standing = model.verify(dir, diff, high);
  } catch {
    // Not checked, so all of them stay, and the result is not saved.
    checked = false;
  }
  return {
    findings: findings.filter((f) => f.severity !== 'high' || standing.includes(high.indexOf(f))),
    checked,
  };
}

function checkCommit(dir, git, source, model) {
  const sha = git('rev-parse', `${source}^{commit}`);
  // Nothing to review when every commit is already on a remote.
  const unpushed = [sha, '--not', '--remotes'];
  if (!git('rev-list', ...unpushed)) return PASS;

  const folder = resolve(dir, git('rev-parse', '--git-common-dir'), 'claude-review');
  const cache = join(folder, `${sha}.json`);
  let saved = null;
  try {
    saved = JSON.parse(readFileSync(cache, 'utf8'));
  } catch {
    // Not reviewed yet.
  }

  // Blocked rounds in a row on this branch. "high" does not count: it never passes.
  const branch = git('rev-parse', '--abbrev-ref', source);
  // A detached HEAD or a commit id is no branch: nothing to count.
  const named = branch !== '' && branch !== 'HEAD';
  const counter = join(folder, `rounds-${encodeURIComponent(branch)}`);
  let rounds = 0;
  try {
    // A broken file must not turn off the round limit.
    if (named) rounds = Number(readFileSync(counter, 'utf8')) || 0;
  } catch {
    // No blocked round yet.
  }

  let findings = saved?.findings;
  let checked = true;
  if (!findings) {
    // The patch of each new commit. A merge shows only what was resolved by
    // hand, so changes that came from main are not reviewed again.
    const diff = git('log', '--reverse', '-p', '--cc', '--format=commit %h %s', ...unpushed);
    ({ findings, checked } = withCheckout(git, sha, (checkout) => review(checkout, diff, model)));
  }

  const result = decide(findings, saved?.state ?? null, rounds);
  mkdirSync(folder, { recursive: true });
  // A push that passes starts the count again.
  if (!result.block) rmSync(counter, { force: true });
  else if (named && !saved && result.state === 'shown') writeFileSync(counter, String(rounds + 1));
  if (checked) {
    writeFileSync(cache, JSON.stringify({ state: result.state, findings }));
  }
  return result;
}

// In the sandbox the hook runs outside it. A repo made there can have git config
// that starts a program, so only the listed git folders are used.
// A folder that cannot be checked is not listed: the folder can appear before the push runs.
function isListed(dir, git, list) {
  try {
    const folder = realpathSync.native(resolve(dir, git('rev-parse', '--git-common-dir')));
    return list.split(delimiter).some((repo) => existsSync(repo) && realpathSync.native(repo) === folder);
  } catch {
    return false;
  }
}

export function check({ cwd, tool_input }, model = claude, env = process.env) {
  const push = readPush(tool_input?.command ?? '');
  if (!push) return PASS;
  if (push.refuse) return { block: true, message: push.refuse };

  try {
    const dir = resolve(cwd, expandHome(fromShell(push.dir ?? '.')));
    const safe = ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false'];
    const git = (...args) =>
      execFileSync('git', ['-C', dir, ...safe, ...args], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).trim();
    if (env.REVIEW_REPOS && !isListed(dir, git, env.REVIEW_REPOS)) {
      return { block: true, message: 'This folder is not a repo of the factory. Push from a repo or a worktree of it.' };
    }
    if (push.implicit && /^(main|master)$/.test(git('branch', '--show-current'))) {
      return { block: true, message: 'Do not push to main. Open a pull request.' };
    }
    for (const source of push.sources) {
      // "git push origin v1" looks like a branch: ask git what the name is.
      let name;
      try {
        name = git('rev-parse', '--verify', '--symbolic-full-name', source);
      } catch {
        // What cannot be looked up cannot be reviewed.
        return { block: true, message: `Git does not know "${source}". Push an existing branch.` };
      }
      if (name.startsWith('refs/tags/')) {
        return { block: true, message: 'Tags are releases: the user pushes a tag.' };
      }
      const result = checkCommit(dir, git, source, model);
      if (result.block || result.warning) return result;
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
