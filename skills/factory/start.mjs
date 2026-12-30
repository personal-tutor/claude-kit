// Start here: the only script of the factory that is run. SKILL.md says when.
//   node start.mjs next <tickets.json> <limit>
import { readFileSync } from 'node:fs';

import { pickNext } from './queue.mjs';

const [command, ...args] = process.argv.slice(2);

if (command === 'next') {
  const [file, limit] = args;
  console.log(JSON.stringify(pickNext(JSON.parse(readFileSync(file, 'utf8')), Number(limit)), null, 2));
} else {
  console.error(`Unknown command: ${command ?? '(none)'}. Use: next.`);
  process.exitCode = 1;
}
