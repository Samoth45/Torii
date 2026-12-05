import { describe, expect, it } from 'vitest';

import { parseUnifiedDiff, touchedTests } from './diff.ts';
import type { TestCase } from './reports.ts';

const test = (file: string, line: number | undefined, title = `[CAT-01] at ${line}`): TestCase => ({
  file,
  title,
  status: 'passed',
  passed: true,
  ...(line === undefined ? {} : { line }),
});

describe('diff of the branch', () => {
  it('[NFR-MAINT-01] reads added and modified lines from git diff --unified=0', () => {
    const diff = [
      'diff --git a/src/a.test.ts b/src/a.test.ts',
      '--- a/src/a.test.ts',
      '+++ b/src/a.test.ts',
      '@@ -3 +3 @@ describe',
      '-old',
      '+new',
      '@@ -10,2 +10,0 @@',
      '-removed',
      '-removed',
      '@@ -20,0 +19,3 @@',
      '+a',
      '+b',
      '+c',
      'diff --git a/src/gone.test.ts b/src/gone.test.ts',
      'deleted file mode 100644',
      '--- a/src/gone.test.ts',
      '+++ /dev/null',
      '@@ -1,5 +0,0 @@',
      'diff --git a/src/new.test.ts b/src/new.test.ts',
      'new file mode 100644',
      '--- /dev/null',
      '+++ b/src/new.test.ts',
      '@@ -0,0 +1,2 @@',
    ].join('\n');

    expect(parseUnifiedDiff(diff)).toEqual(
      new Map([
        ['src/a.test.ts', new Set([3, 10, 19, 20, 21])],
        ['src/new.test.ts', new Set([1, 2])],
      ]),
    );
  });

  it('[NFR-MAINT-01] a test is touched when a changed line falls between its start and the next test', () => {
    const tests = [
      test('a.test.ts', 5),
      test('a.test.ts', 12),
      test('a.test.ts', 30),
      test('b.test.ts', 1),
    ];
    const touched = touchedTests(tests, new Map([['a.test.ts', new Set([14])]]));

    expect([...touched].map((t) => t.line)).toEqual([12]);
    expect(touchedTests(tests, new Map([['a.test.ts', 'all']])).size).toBe(3);
    // Without a location, any change in the file counts.
    expect(
      touchedTests([test('c.test.ts', undefined)], new Map([['c.test.ts', new Set([99])]])).size,
    ).toBe(1);
  });
});
