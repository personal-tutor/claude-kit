// Posts the result of the Claude review on a pull request: one summary comment
// that is updated on each run, and inline comments on changed lines.
//   env: REVIEW_OUTPUT, DIFF_FILE, REPO, PR_NUMBER, HEAD_SHA, GH_TOKEN
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const MARKER = '<!-- claude-review -->';
export const INLINE_MARKER = '<!-- claude-review-inline -->';
const BOT = 'github-actions[bot]';
const SEVERITIES = ['high', 'medium', 'low'];

// The model reads untrusted text and its answer is public.
export const redact = (text) => text.replace(/sk-ant-[\w-]+/g, '[REDACTED]');

export function formatComment({ summary, findings }, sha) {
  const list = [...findings]
    .sort(
      (a, b) =>
        SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity),
    )
    .map(({ severity, file, line, text }) => {
      const place = line ? `${file}:${line}` : file;
      return `- **${severity}** \`${place}\`: ${text}`;
    });
  return redact(
    [
      MARKER,
      `**Claude review** of commit ${sha.slice(0, 7)}`,
      '',
      summary,
      '',
      list.length > 0 ? list.join('\n') : 'No problems found.',
    ].join('\n'),
  );
}

export function findOwnComment(comments) {
  const own = comments.find(
    (c) => c.user.login === BOT && c.body.startsWith(MARKER),
  );
  return own?.id ?? null;
}

// GitHub accepts an inline comment only on a line that the diff shows.
export function commentableLines(diff) {
  const files = new Map();
  let lines;
  let next = 0;
  let oldLeft = 0;
  let newLeft = 0;

  for (const row of diff.split('\n')) {
    if (oldLeft > 0 || newLeft > 0) {
      if (row.startsWith('\\')) continue;
      if (!row.startsWith('+')) oldLeft -= 1;
      if (!row.startsWith('-')) {
        lines?.add(next);
        next += 1;
        newLeft -= 1;
      }
    } else if (row.startsWith('+++ ')) {
      lines = undefined;
      if (row.startsWith('+++ b/')) {
        lines = new Set();
        files.set(row.slice('+++ b/'.length).trimEnd(), lines);
      }
    } else {
      const hunk = row.match(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
      if (!hunk) continue;
      oldLeft = Number(hunk[1] ?? 1);
      next = Number(hunk[2]);
      newLeft = Number(hunk[3] ?? 1);
    }
  }
  return files;
}

export function planInline(findings, existing, lines) {
  const answered = new Set(existing.map((c) => c.in_reply_to_id));
  const own = existing.filter(
    (c) => c.user.login === BOT && c.body.startsWith(INLINE_MARKER),
  );
  const kept = own.filter((c) => answered.has(c.id));
  const toDelete = own.filter((c) => !answered.has(c.id)).map((c) => c.id);
  const toPost = findings
    .filter((f) => lines.get(f.file)?.has(f.line))
    .filter((f) => !kept.some((c) => c.path === f.file && c.line === f.line))
    .map((f) => ({
      path: f.file,
      line: f.line,
      body: redact(`${INLINE_MARKER}\n**${f.severity}**: ${f.text}`),
    }));
  return { toDelete, toPost };
}

function parseReview(output) {
  if (!output) {
    throw new Error('No review output. See the log of the review job.');
  }
  const review = JSON.parse(output);
  if (typeof review.summary !== 'string' || !Array.isArray(review.findings)) {
    throw new Error('The review output has no summary or findings.');
  }
  return review;
}

function gh(args, body) {
  const input = body && JSON.stringify(body);
  const out = execFileSync(
    'gh',
    ['api', ...args, ...(body ? ['--input', '-'] : [])],
    { input, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  );
  return out ? JSON.parse(out) : null;
}

const list = (path) => gh([path, '--paginate', '--slurp']).flat();

function publish({ REVIEW_OUTPUT, DIFF_FILE, REPO, PR_NUMBER, HEAD_SHA }) {
  const review = parseReview(REVIEW_OUTPUT);
  const issues = `repos/${REPO}/issues`;
  const pulls = `repos/${REPO}/pulls`;

  const body = formatComment(review, HEAD_SHA);
  const id = findOwnComment(list(`${issues}/${PR_NUMBER}/comments`));
  if (id) gh([`${issues}/comments/${id}`, '-X', 'PATCH'], { body });
  else gh([`${issues}/${PR_NUMBER}/comments`], { body });

  const { toDelete, toPost } = planInline(
    review.findings,
    list(`${pulls}/${PR_NUMBER}/comments`),
    commentableLines(readFileSync(DIFF_FILE, 'utf8')),
  );
  for (const old of toDelete) gh([`${pulls}/comments/${old}`, '-X', 'DELETE']);
  for (const comment of toPost) {
    gh([`${pulls}/${PR_NUMBER}/comments`], {
      ...comment,
      commit_id: HEAD_SHA,
      side: 'RIGHT',
    });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    publish(process.env);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
