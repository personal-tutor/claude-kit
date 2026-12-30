// Chooses the next ticket of the factory. No calls to GitHub: the tickets come in.

const PRIORITIES = ['Urgent', 'High', 'Medium', 'Low'];
// A link to an issue or pull request, "owner/repo#2" or "#2".
const REF =
  /github\.com\/([\w.-]+\/[\w.-]+)\/(?:issues|pull)\/(\d+)|(?<![\w/.-])([\w.-]+\/[\w.-]+)#(\d+)|(?<![\w/#&])#(\d+)/g;

export function parseTicket(body, repo) {
  const text = (body ?? '').replace(/\r\n/g, '\n');
  const owner = text.match(/\*\*Owner:\*\*\s*`?(Claude|me)\b/)?.[1] ?? null;
  const section = text.match(/^## Depends on[ \t]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m)?.[1];
  if (section === undefined) return { owner, blockers: null, problem: 'no "Depends on" section' };
  const unreadable = { owner, blockers: null, problem: 'cannot read the "Depends on" section' };
  const refs = [...section.matchAll(REF)].map(
    (m) => `${m[1] ?? m[3] ?? repo}#${m[2] ?? m[4] ?? m[5]}`,
  );
  // "backend#2" is not a link: better no ticket than a lost blocker.
  if (/[\w.-]#\d/.test(section.replace(REF, ''))) return unreadable;
  if (refs.length > 0) return { owner, blockers: [...new Set(refs)] };
  // Plain or as a list item.
  return /^\s*(?:[-*+]\s+)?Nothing\b/i.test(section) ? { owner, blockers: [] } : unreadable;
}

const repoOf = (ref) => ref.split('#')[0];
const numberOf = (ref) => Number(ref.split('#')[1]);
const rank = (priority) => (PRIORITIES.indexOf(priority) + 1 || PRIORITIES.length + 1) - 1;

// A feature is a parent issue with its sub-issues, or one ticket without a parent.
function countWaiting(tickets) {
  const parents = new Set(tickets.map((t) => t.parent).filter(Boolean));
  const features = new Map();
  for (const t of tickets) {
    if (t.state !== 'open' || parents.has(t.ref)) continue;
    const key = t.parent ?? t.ref;
    features.set(key, (features.get(key) ?? true) && t.status === 'In review');
  }
  return [...features.values()].filter(Boolean).length;
}

// Can the ticket start? "stackOn" is the open blocker whose branch it starts from.
function check(ticket, { blockers, problem }, byRef) {
  if (ticket.labels.includes('stuck')) return { why: 'stuck' };
  if (blockers === null) return { why: problem };
  const open = blockers.filter((ref) => byRef.get(ref)?.state !== 'closed');
  if (open.length === 0) return { stackOn: null };
  const [first] = open;
  const blocker = byRef.get(first);
  const stacks =
    open.length === 1 &&
    blocker?.status === 'In review' &&
    repoOf(first) === repoOf(ticket.ref) &&
    Boolean(ticket.parent) &&
    blocker.parent === ticket.parent;
  return stacks ? { stackOn: first } : { why: `waits for ${open.join(', ')}` };
}

// "repos" are the names the factory works in. Tickets of other repos only block.
// "authors" are the logins whose ticket text the factory follows.
export function pickNext(tickets, limit, repos, authors) {
  const ours = (t) => !repos || repos.includes(repoOf(t.ref).split('/')[1]);
  const byRef = new Map(tickets.map((t) => [t.ref, t]));
  const parsed = new Map(tickets.map((t) => [t.ref, parseTicket(t.body, repoOf(t.ref))]));
  const unblocks = (ref) =>
    tickets.filter((t) => t.state === 'open' && parsed.get(t.ref).blockers?.includes(ref)).length;
  const order = (a, b) =>
    rank(a.priority) - rank(b.priority) ||
    unblocks(b.ref) - unblocks(a.ref) ||
    numberOf(a.ref) - numberOf(b.ref);

  const skipped = [];
  const startable = (status) =>
    tickets
      .filter((t) => ours(t) && t.state === 'open' && t.status === status && parsed.get(t.ref).owner === 'Claude')
      .sort(order)
      .flatMap((t) => {
        let outside;
        if (authors && !authors.includes(t.author)) outside = 'author is not allowed';
        else if (status === 'In progress' && !t.started) outside = 'not started by the factory';
        const { why, stackOn } = outside ? { why: outside } : check(t, parsed.get(t.ref), byRef);
        if (why) skipped.push({ ref: t.ref, why });
        return why ? [] : [{ ref: t.ref, resume: status === 'In progress', stackOn }];
      });

  const [resumed] = startable('In progress');
  const [ready] = startable('Ready');
  const waiting = countWaiting(tickets.filter(ours));
  const full = !resumed && waiting >= limit;
  const next = resumed ?? (full ? null : ready ?? null);
  let reason = next ? '' : 'No ticket can start.';
  if (full) reason = `${waiting} features wait for the user.`;
  return { next, reason, waiting, skipped };
}
