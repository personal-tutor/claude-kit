// The model reads untrusted text and its answer is public,
// so anything that looks like a token is hidden before posting.
const TOKENS = /(sk-ant-|gh[a-z]_|github_pat_)[\w-]+/g;

export const redact = (text) => text.replace(TOKENS, '[REDACTED]');
