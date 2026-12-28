// Prints why the Claude review failed. The action hides this text from the log.
//   node error.mjs <execution file>
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { redact } from './redact.mjs';

export function failureReason(log) {
  const last = log.findLast((message) => message.type === 'result');
  // The answer of a successful run is not printed: the log is public.
  if (!last?.is_error) return 'Claude reported no error text.';
  const text = last.errors?.join('\n') || last.result || last.subtype;
  return redact(text || 'Unknown error.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) console.log('Claude did not start. See the step above.');
  else console.log(failureReason(JSON.parse(readFileSync(file, 'utf8'))));
}
