// Start here: the only script of the factory that is run. SKILL.md says when.
//   node start.mjs next <tickets.json>
//   node start.mjs ticket <repoName> <ref> [stackOnBranch]
//   node start.mjs ticket <repoName> <ref> --resume <sessionId>   (answer on stdin)
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { pickNext } from './queue.mjs';
import { runTicket } from './session.mjs';

const print = (value) => console.log(JSON.stringify(value, null, 2));
const [command, ...args] = process.argv.slice(2);

if (command === 'next') {
  const [file] = args;
  const { limits, repos, authors } = JSON.parse(readFileSync('factory.json', 'utf8'));
  const tickets = JSON.parse(readFileSync(file, 'utf8'));
  print(pickNext(tickets, limits.waitingFeatures, repos.map((r) => r.name), authors ?? []));
} else if (command === 'ticket' && args[2] === '--resume' && !args[3]) {
  // Without it a new session would start and the answer would be lost.
  console.error('--resume needs a session ID.');
  process.exitCode = 1;
} else if (command === 'ticket') {
  const [repoName, ref, third, sessionId] = args;
  const resume = third === '--resume' ? sessionId : undefined;
  // This command runs outside the sandbox, so it loads factory.json and
  // .mcp.json only from its own clone, never from the current folder.
  const root = resolve(import.meta.dirname, '..', '..');
  print(
    await runTicket({
      root,
      config: JSON.parse(readFileSync(join(root, 'factory.json'), 'utf8')),
      repoName,
      ref,
      stackOn: resume ? undefined : third,
      resume,
      answer: resume ? readFileSync(0, 'utf8') : undefined,
    }),
  );
} else {
  console.error(`Unknown command: ${command ?? '(none)'}. Use: next, ticket.`);
  process.exitCode = 1;
}
