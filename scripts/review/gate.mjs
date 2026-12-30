// Turns the check red when the review has a "high" finding. It runs after the
// comments are posted.
//   env: REVIEW_OUTPUT
import { fileURLToPath } from 'node:url';

export function countHigh(output) {
  if (!output) throw new Error('No review output. See the log of the review job.');
  return JSON.parse(output).findings.filter((f) => f.severity === 'high').length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const high = countHigh(process.env.REVIEW_OUTPUT);
    if (high > 0) {
      console.error(`${high} high finding(s). Fix them before the merge.`);
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
