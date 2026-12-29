// Finds the lines that can get an inline comment: GitHub accepts one
// only on a line that the diff shows.
export function commentableLines(diff) {
  const files = new Map();
  let lines;
  let next = 0; // number of the next line in the new file
  let oldLeft = 0; // lines left in the current hunk, old and new side
  let newLeft = 0;

  for (const row of diff.split('\n')) {
    if (oldLeft > 0 || newLeft > 0) {
      // Inside a hunk. "\ No newline at end of file" is not a line.
      if (row.startsWith('\\')) continue;
      if (!row.startsWith('+')) oldLeft -= 1;
      if (!row.startsWith('-')) {
        lines?.add(next);
        next += 1;
        newLeft -= 1;
      }
    } else if (row.startsWith('+++ ')) {
      // A new file. A deleted one is "+++ /dev/null" and gets no lines.
      lines = undefined;
      if (row.startsWith('+++ b/')) {
        lines = new Set();
        files.set(row.slice('+++ b/'.length).trimEnd(), lines);
      }
    } else {
      const hunk = row.match(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
      if (!hunk) continue;
      oldLeft = Number(hunk[1] ?? 1);
      next = Number(hunk[2]);
      newLeft = Number(hunk[3] ?? 1);
    }
  }
  return files;
}
