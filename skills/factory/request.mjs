// Reads the "ticket" command. It runs outside the sandbox and a session writes
// the command, so only known forms pass.
const USE = 'Use: ticket <repoName> <ref> [branch] or ticket <repoName> <ref> --resume';
const SESSION_ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const BRANCH = /^[A-Za-z0-9][\w./-]*$/;

export function readRequest([repoName, ref, third, ...rest], config, readState) {
  if (!repoName || !ref || rest.length) throw new Error(USE);
  if (!config.repos.some((r) => r.name === repoName)) throw new Error(`${repoName} is not in factory.json.`);
  if (!new RegExp(`^${config.owner}/${repoName}#\\d+$`).test(ref)) {
    throw new Error(`"${ref}" is not a ticket of ${repoName}.`);
  }
  if (third !== '--resume') {
    if (third !== undefined && (!BRANCH.test(third) || third.includes('..'))) {
      throw new Error(`"${third}" is not a branch.`);
    }
    return { repoName, ref, stackOn: third };
  }
  // The answer comes from the file: a redirect or a pipe would keep the command in the sandbox.
  const { sessionId, answer } = readState()[ref] ?? {};
  if (!SESSION_ID.test(sessionId ?? '') || !answer) throw new Error(`${ref} has no saved session and answer.`);
  return { repoName, ref, resume: sessionId, answer };
}
