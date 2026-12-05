// Tests added or modified by the branch (specs 10): lines changed in `git diff --unified=0`
// against the merge base, mapped to the tests through their location in the reports.
import type { TestCase } from './reports.ts';

/** Changed lines of each file (new numbering), or `all` for a file git does not track yet. */
export type FileChanges = ReadonlyMap<string, ReadonlySet<number> | 'all'>;

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/;

export const parseUnifiedDiff = (diff: string): Map<string, Set<number>> => {
  const changes = new Map<string, Set<number>>();
  let current: Set<number> | undefined;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) {
      const path = line.slice(4);
      if (path === '/dev/null') {
        current = undefined;
      } else {
        current = new Set();
        changes.set(path.replace(/^b\//, ''), current);
      }
      continue;
    }
    const hunk = HUNK.exec(line);
    if (hunk && current) {
      const start = Number(hunk[1]);
      const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
      // A pure deletion (`+n,0`) changes the test around line n.
      if (count === 0) current.add(start);
      for (let offset = 0; offset < count; offset += 1) current.add(start + offset);
    }
  }
  for (const [file, lines] of changes) if (lines.size === 0) changes.delete(file);
  return changes;
};

/** A test is touched when a changed line lies between its start and the start of the next test. */
export const touchedTests = (tests: readonly TestCase[], changes: FileChanges): Set<TestCase> => {
  const touched = new Set<TestCase>();
  const byFile = Map.groupBy(tests, (test) => test.file);
  for (const [file, fileTests] of byFile) {
    const changed = changes.get(file);
    if (changed === undefined) continue;
    if (changed === 'all') {
      for (const test of fileTests) touched.add(test);
      continue;
    }
    const located = fileTests
      .filter((test) => test.line !== undefined)
      .sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
    for (const test of fileTests) {
      if (test.line === undefined) {
        touched.add(test);
        continue;
      }
      const start = test.line;
      const next =
        located.find((other) => (other.line ?? 0) > start)?.line ?? Number.POSITIVE_INFINITY;
      if ([...changed].some((line) => line >= start && line < next)) touched.add(test);
    }
  }
  return touched;
};
