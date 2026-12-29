// Calls the GitHub API with the gh tool of the runner. It reads GH_TOKEN.
import { execFileSync } from 'node:child_process';

function gh(args, body) {
  const out = execFileSync(
    'gh',
    ['api', ...args, ...(body ? ['--input', '-'] : [])],
    {
      input: body && JSON.stringify(body),
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    },
  );
  return out ? JSON.parse(out) : null;
}

export const api = {
  // All pages of a list, as one array.
  list: (path) => gh([path, '--paginate', '--slurp']).flat(),
  send: (method, path, body) => gh([path, '-X', method], body),
};
