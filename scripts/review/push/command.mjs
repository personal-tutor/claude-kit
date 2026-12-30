// Finds "git push" in a shell command (Bash or PowerShell).
// This guards against mistakes, it is not a security boundary.

// Commands that change what HEAD is: the hook runs before them.
const CHANGES_HEAD = /^(commit|merge|rebase|cherry-pick|switch|checkout|reset|pull|tag)$/;
const PROTECTED = /^(refs\/heads\/)?(main|master)$/;
// Options of git itself whose value is the next word.
const TAKES_VALUE = /^(-C|-c|--git-dir|--work-tree|--namespace)$/;
const PUSH_TAKES_VALUE = /^(-o|--push-option|--repo|--receive-pack|--exec)$/;
const CHANGES_FOLDER = /^(cd|pushd|Set-Location|Push-Location)$/;

// Splits into commands and words. A quoted text stays one word.
function split(command) {
  const commands = [[]];
  const pattern = /"((?:\\.|[^"\\])*)"|'([^']*)'|(\d*>>?&?\d*|<)|(&&|\|\||[;|&\n(){}])|([^\s"';|&(){}<>]+)/g;
  // Continued lines are one command. The text of a here-document is data.
  const lines = command.replace(/[\\`]\r?\n/g, ' ');
  const code = lines.replace(/<<-?\s*['"]?(\w+)['"]?[\s\S]*?\n\1\b/g, '');
  let target = false;
  for (const [, double, single, redirect, separator, word] of code.matchAll(pattern)) {
    if (redirect) {
      // "> file" has its target in the next word, "2>&1" has none.
      target = !/&\d/.test(redirect);
    } else if (separator) {
      commands.push([]);
      target = false;
    } else if (target) {
      target = false;
    } else {
      commands.at(-1).push(double ?? single ?? word);
    }
  }
  return commands;
}

// Drops words like "do", "timeout 60" and "A=1" before the program.
function program(words) {
  let start = 0;
  while (/^(do|then|else|timeout|\d+[smh]?|\w+=.*)$/.test(words[start] ?? '')) start += 1;
  return words.slice(start);
}

// Pushes that can destroy work or publish a release stay with the user.
const FORBIDDEN = {
  'No force push.': /^(--force.*|-[a-z]*f[a-z]*|\+.*)$/,
  'Do not delete remote branches.': /^(--delete|--prune|-[a-z]*d[a-z]*|:.*)$/,
  'Tags are releases: the user pushes a tag.': /^(--tags|--follow-tags|tag|(.*:)?refs\/tags\/.*)$/,
};

// The folder after "cd" or "git -C": an absolute path replaces the old one.
function join(from, to) {
  if (!from || /^([/~]|[a-z]:)/i.test(to)) return to;
  return `${from}/${to}`;
}

function readArgs(args, dir) {
  if (args.some((a) => a === '--all' || a === '--mirror')) {
    return { refuse: 'Push one branch at a time.' };
  }
  const positional = args.filter(
    (a, i) => !a.startsWith('-') && !PUSH_TAKES_VALUE.test(args[i - 1] ?? ''),
  );
  const refspecs = positional.slice(1).map((r) => r.replace(/^\+/, ''));
  if ([dir ?? '', ...positional].some((word) => word.includes('$'))) {
    return { refuse: 'Push one repo with a literal path and branch name.' };
  }
  if (refspecs.some((r) => PROTECTED.test(r.split(':').at(-1)))) {
    return { refuse: 'Do not push to main. Open a pull request.' };
  }
  const words = args.filter((a, i) => !PUSH_TAKES_VALUE.test(args[i - 1] ?? ''));
  for (const [refuse, pattern] of Object.entries(FORBIDDEN)) {
    if (words.some((word) => pattern.test(word))) return { refuse };
  }
  // One review takes minutes, and the hook has one time limit.
  if (refspecs.length > 1) return { refuse: 'Push one branch at a time.' };
  const [refspec] = refspecs;
  // Without a destination, git pushes to the current branch.
  const implicit = !refspec || refspec === 'HEAD' || refspec === '@';
  const source = (refspec ?? 'HEAD').split(':')[0];
  return { dir, sources: source ? [source] : [], implicit };
}

// Returns null when there is no push.
export function readPush(command) {
  let dir = null;
  let changed = false;
  let push = null;
  for (const words of split(command)) {
    const [name, ...rest] = program(words);
    if (CHANGES_FOLDER.test(name)) {
      const target = rest.find((word) => !word.startsWith('-'));
      if (target) dir = join(dir, target);
    }
    if (name !== 'git') continue;
    let at = 0;
    let folder = dir;
    while (rest[at]?.startsWith('-')) {
      if (rest[at] === '-C') folder = join(folder, rest[at + 1] ?? '.');
      at += TAKES_VALUE.test(rest[at]) ? 2 : 1;
    }
    if (CHANGES_HEAD.test(rest[at])) changed = true;
    if (rest[at] !== 'push') continue;
    if (changed) return { refuse: 'Run git push as its own command, after the commit.' };
    if (push) return { refuse: 'Run one git push in a command.' };
    push = readArgs(rest.slice(at + 1), folder);
    if (push.refuse) return push;
  }
  return push;
}
