// Start here: the only script of the factory that is run. SKILL.md says when.
//   node start.mjs next <tickets.json>
//   node start.mjs ticket <repoName> <ref> [stackOnBranch]
//   node start.mjs ticket <repoName> <ref> --resume   (session and answer from the state file)
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { pickNext } from './queue.mjs';
import { readRequest } from './request.mjs';
import { runTicket } from './session.mjs';

const print = (value) => console.log(JSON.stringify(value, null, 2));
const [command, ...args] = process.argv.slice(2);

if (command === 'next') {
  const [file] = args;
  const { limits, repos, authors } = JSON.parse(readFileSync('factory.json', 'utf8'));
  const tickets = JSON.parse(readFileSync(file, 'utf8'));
  print(pickNext(tickets, limits.waitingFeatures, repos.map((r) => r.name), authors ?? []));
} else if (command === 'ticket') {
  // This command runs outside the sandbox, so it loads factory.json, .mcp.json
  // and the state only from its own clone, never from the current folder.
  const root = resolve(import.meta.dirname, '..', '..');
  const config = JSON.parse(readFileSync(join(root, 'factory.json'), 'utf8'));
  const state = () => {
    const file = join(root, '.factory-state.json');
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  };
  print(await runTicket({ root, config, ...readRequest(args, config, state) }));
} else {
  console.error(`Unknown command: ${command ?? '(none)'}. Use: next, ticket.`);
  process.exitCode = 1;
}
