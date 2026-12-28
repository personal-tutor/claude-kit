// The model reads untrusted text and its answer is public,
// so anything that looks like a token is hidden before posting.
// A prefix inside a word is not a token: "right_margin" has "ght_".
const TOKENS = /(?<![a-zA-Z0-9])(sk-ant-|gh[pousr]_|github_pat_)[\w-]+/g;

export const redact = (text) => text.replace(TOKENS, '[REDACTED]');
