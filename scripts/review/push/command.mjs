// Finds "git push" in a shell command (Bash or PowerShell).
// This guards against mistakes, it is not a security boundary.

// Commands that change what HEAD is: the hook runs before them.
const CHANGES_HEAD = /^(commit|merge|rebase|cherry-pick|switch|checkout|reset|pull)$/;
const PROTECTED = /^(refs\/heads\/)?(main|master)$/;

// Splits into commands and words. A quoted text stays one word.
function split(command) {
  const commands = [[]];
  const pattern = /"((?:\\.|[^"\\])*)"|'([^']*)'|(\d*>&?\d*)|(&&|\|\||[;|&\n(){}])|([^\s"';|&(){}<>]+)/g;
  // The text of a here-document is data, not commands.
  const code = command.replace(/<<-?\s*['"]?(\w+)['"]?[\s\S]*?\n\1\b/g, '');
  for (const [, double, single, redirect, separator, word] of code.matchAll(pattern)) {
    if (redirect) continue;
    if (separator) commands.push([]);
    else commands.at(-1).push(double ?? single ?? word);
  }
  return commands;
}

// Drops words like "do", "timeout 60" and "A=1" before the program.
function program(words) {
  let start = 0;
  while (/^(do|then|else|timeout|\d+[smh]?|\w+=.*)$/.test(words[start] ?? '')) start += 1;
  return words.slice(start);
}

function readArgs(args, dir) {
  if (args.some((a) => a === '--all' || a === '--mirror')) {
    return { refuse: 'Push one branch at a time.' };
  }
  const positional = args.filter((a) => !a.startsWith('-'));
  const refspecs = positional.slice(1).map((r) => r.replace(/^\+/, ''));
  if ([dir ?? '', ...positional].some((word) => word.includes('$'))) {
    return { refuse: 'Push one repo with a literal path and branch name.' };
  }
  if (refspecs.some((r) => PROTECTED.test(r.split(':').at(-1)))) {
    return { refuse: 'Do not push to main. Open a pull request.' };
  }
  const deletes = args.includes('--delete') || args.includes('-d');
  const sources = refspecs.map((r) => r.split(':')[0]).filter(Boolean);
  return {
    dir,
    sources: deletes ? [] : refspecs.length ? sources : ['HEAD'],
    implicit: refspecs.length === 0,
  };
}

// Returns null when there is no push.
export function readPush(command) {
  let dir = null;
  let changed = false;
  for (const words of split(command)) {
    const [name, ...rest] = program(words);
    if (name === 'cd' || name === 'Set-Location') dir = rest[0] ?? dir;
    if (name !== 'git') continue;
    let at = 0;
    let folder = dir;
    while (rest[at] === '-C' || rest[at] === '-c') {
      if (rest[at] === '-C') folder = rest[at + 1];
      at += 2;
    }
    if (CHANGES_HEAD.test(rest[at])) changed = true;
    if (rest[at] !== 'push') continue;
    if (changed) return { refuse: 'Run git push as its own command, after the commit.' };
    return readArgs(rest.slice(at + 1), folder);
  }
  return null;
}
