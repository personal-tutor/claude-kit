// What to do with the findings. "high" blocks for good. Other findings stop
// the first push of a commit, so Claude reads them and then decides.
import { redact } from '../redact.mjs';

const list = (findings) =>
  findings
    .map((f) => `- ${f.severity} ${f.file}${f.line ? `:${f.line}` : ''}: ${f.text}`)
    .join('\n');

const HIGH =
  'Local review found a high problem. Fix it and commit. Do not go around this block. ' +
  'If you think the finding is wrong, ask the user, who can push.';
const OTHER =
  'Local review found points. Fix what is real and commit. If nothing needs a fix, ' +
  'push the same commit again. Put what you do not fix into the pull request.';

// state is what an earlier push of the same commit ended with, or null.
export function decide(findings, state) {
  if (findings.length === 0) return { block: false, state: 'clean' };
  const high = findings.some((f) => f.severity === 'high');
  if (!high && state === 'shown') return { block: false, state: 'shown' };
  return {
    block: true,
    state: high ? 'high' : 'shown',
    message: redact(`${high ? HIGH : OTHER}\n${list(findings)}`),
  };
}
