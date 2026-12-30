// Posts the result of the Claude review on a pull request: one summary comment
// that is updated on each run, and inline comments on changed lines.
//   env: REVIEW_OUTPUT, DIFF_FILE, REPO, PR_NUMBER, HEAD_SHA, GH_TOKEN
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { commentableLines } from './diff.mjs';
import { formatComment } from './format.mjs';
import { api as github } from './github.mjs';
import { findOwnComment, planInline } from './plan.mjs';

// The output of a model is input for us: check it before use.
function parseReview(output) {
  if (!output) {
    throw new Error('No review output. See the log of the review job.');
  }
  const review = JSON.parse(output);
  if (typeof review.summary !== 'string' || !Array.isArray(review.findings)) {
    throw new Error('The review output has no summary or findings.');
  }
  return review;
}

export function publish(env, api = github) {
  const { REVIEW_OUTPUT, DIFF_FILE, REPO, PR_NUMBER, HEAD_SHA } = env;
  const review = parseReview(REVIEW_OUTPUT);
  const issues = `repos/${REPO}/issues`;
  const pulls = `repos/${REPO}/pulls`;

  const body = formatComment(review, HEAD_SHA);
  const id = findOwnComment(api.list(`${issues}/${PR_NUMBER}/comments`));
  if (id) api.send('PATCH', `${issues}/comments/${id}`, { body });
  else api.send('POST', `${issues}/${PR_NUMBER}/comments`, { body });

  const { toDelete, toPost } = planInline(
    review.findings,
    api.list(`${pulls}/${PR_NUMBER}/comments`),
    commentableLines(readFileSync(DIFF_FILE, 'utf8')),
  );
  // New comments go first: if one is refused, the old ones are still there.
  const refused = [];
  for (const comment of toPost) {
    try {
      api.send('POST', `${pulls}/${PR_NUMBER}/comments`, {
        ...comment,
        commit_id: HEAD_SHA,
        side: 'RIGHT',
      });
    } catch (error) {
      refused.push(`${comment.path}:${comment.line}: ${error.message}`);
    }
  }
  if (refused.length > 0) {
    throw new Error(`Inline comments were refused.\n${refused.join('\n')}`);
  }
  for (const old of toDelete) api.send('DELETE', `${pulls}/comments/${old}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    publish(process.env);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
