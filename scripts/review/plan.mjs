// Decides what to change on the pull request. No calls to GitHub here.
import { INLINE_MARKER, MARKER, formatInline } from './format.mjs';

// The author of comments made with the workflow token.
const BOT = 'github-actions[bot]';

const isOurs = (comment, marker) =>
  comment.user?.login === BOT && comment.body.startsWith(marker);

export function findOwnComment(comments) {
  return comments.find((c) => isOurs(c, MARKER))?.id ?? null;
}

export function planInline(findings, existing, lines) {
  // A comment with a reply is a conversation: it is never deleted.
  const answered = new Set(existing.map((c) => c.in_reply_to_id));
  const own = existing.filter((c) => isOurs(c, INLINE_MARKER));
  const kept = own.filter((c) => answered.has(c.id));
  const toDelete = own.filter((c) => !answered.has(c.id)).map((c) => c.id);
  const toPost = findings
    .filter((f) => lines.get(f.file)?.has(f.line))
    .filter((f) => !kept.some((c) => c.path === f.file && c.line === f.line))
    .map((f) => ({ path: f.file, line: f.line, body: formatInline(f) }));
  return { toDelete, toPost };
}
