// Text of the comments.
import { redact } from './redact.mjs';

// Hidden markers: they tell our comments apart from all others.
export const MARKER = '<!-- claude-review -->';
export const INLINE_MARKER = '<!-- claude-review-inline -->';
const SEVERITIES = ['high', 'medium', 'low'];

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

export function formatInline({ severity, text }) {
  return redact(`${INLINE_MARKER}\n**${severity}**: ${text}`);
}
