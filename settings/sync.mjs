// Copies the shared permission rules into each repo's .claude/settings.json.
//   node settings/sync.mjs          update the files
//   node settings/sync.mjs --check  report differences, change nothing
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const REPOS = [
  '.github',
  'claude-kit',
  'personal-ai-tutor-backend',
  'personal-ai-tutor-frontend',
  'personal-ai-tutor-infrastructure',
];

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

// Returns the repos that differ from the template.
export function sync({ root, repos, template, check = false }) {
  // Read every file first, so one bad file stops the run before any write.
  const files = repos.map((repo) => {
    const file = join(root, repo, '.claude', 'settings.json');
    return { repo, file, settings: readJson(file) };
  });

  const changed = [];
  for (const { repo, file, settings } of files) {
    const next = {
      ...settings,
      permissions: { ...settings.permissions, ...template.permissions },
    };
    if (isDeepStrictEqual(next, settings)) continue;
    changed.push(repo);
    if (!check) writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
  }
  return changed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const changed = sync({
    root: resolve(import.meta.dirname, '..', '..'),
    repos: REPOS,
    template: readJson(join(import.meta.dirname, 'permissions.json')),
    check,
  });

  if (changed.length === 0) console.log('All repos match the template.');
  else console.log(`${check ? 'Different' : 'Updated'}: ${changed.join(', ')}`);
  if (check && changed.length > 0) process.exitCode = 1;
}
