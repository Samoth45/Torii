import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { checkTags, checkTask } from './check.ts';
import { parseUnifiedDiff, touchedTests } from './diff.ts';
import { readVitestReport } from './reports.ts';
import type { ReviewFile } from './review.ts';

const report = JSON.parse(
  readFileSync(join(import.meta.dirname, 'fixtures', 'vitest-report.json'), 'utf8'),
) as unknown;
const tests = readVitestReport(report, '/repo');
const known = new Set(['CAT-01', 'CAT-02', 'NFR-SEC-01', 'NFR-MAINT-01']);
const noReview: ReviewFile = { reviews: [], externalTests: [] };

/** Changed lines of the PR, as `git diff --unified=0` gives them. */
const diffTouching = (file: string, firstLine: number, count = 1) =>
  `diff --git a/${file} b/${file}\n--- a/${file}\n+++ b/${file}\n@@ -1,0 +${firstLine},${count} @@\n+changed\n`;

const run = (
  diff: string,
  requirements: Parameters<typeof checkTask>[0]['requirements'],
  review = noReview,
) => {
  const changes = parseUnifiedDiff(diff);
  return checkTask({
    requirements,
    known,
    tests,
    touched: touchedTests(tests, changes),
    changedFiles: new Set(changes.keys()),
    readFile: () => '',
    review,
  });
};

describe('task check', () => {
  it('[NFR-MAINT-01] task check fails when a task requirement has no new test', () => {
    // [CAT-01] passes in the reports, but the PR does not touch it.
    const untouched = run(diffTouching('packages/domain/src/catalog.test.ts', 13), [
      { id: 'CAT-01', kind: 'controlled' },
    ]);
    expect(untouched.errors).toEqual([
      'CAT-01: no test named with this ID was added or modified by the branch',
    ]);

    // Same test, now modified by the PR (line 7 is inside the test that starts at line 5).
    const touched = run(diffTouching('packages/domain/src/catalog.test.ts', 7), [
      { id: 'CAT-01', kind: 'controlled' },
    ]);
    expect(touched.errors).toEqual([]);
    expect(touched.covered).toEqual([
      { id: 'CAT-01', tests: ['[CAT-01] shows the anime details'] },
    ]);
  });

  it('[NFR-MAINT-01] a touched test must pass', () => {
    const result = run(diffTouching('packages/domain/src/catalog.test.ts', 20), [
      { id: 'NFR-SEC-01', kind: 'controlled', criteria: 'CA1' },
    ]);

    expect(result.errors).toEqual([
      'NFR-SEC-01: the tests added or modified for it did not pass: [NFR-SEC-01][CAT-01] session cookie on the details page (failed)',
    ]);
  });

  it('[NFR-MAINT-01] decision tags do not cover a requirement', () => {
    // The test at line 3 only carries [ADR-026], even if its title mentions NFR-MAINT-01.
    const result = run(diffTouching('apps/api/src/maint.test.ts', 3, 2), [
      { id: 'NFR-MAINT-01', kind: 'controlled' },
    ]);

    expect(result.errors).toEqual([
      'NFR-MAINT-01: no test named with this ID was added or modified by the branch',
    ]);
    expect(
      checkTags(
        tests.filter((test) => test.title.startsWith('[ADR-026]')),
        known,
      ),
    ).toEqual([]);
  });

  it('[NFR-MAINT-01] prepared requirements are not controlled, reviewed ones must be declared', () => {
    const requirements = [
      { id: 'NFR-MAINT-01', kind: 'prepared' },
      { id: 'CAT-02', kind: 'review' },
    ] as const;

    expect(run('', [...requirements]).errors).toEqual([
      'CAT-02: marked (revue) but absent from the reviews of specs/review-requirements.json',
    ]);
    const declared: ReviewFile = {
      reviews: [{ id: 'CAT-02', task: 'T-001', link: 'https://github.com/o/r/pull/1' }],
      externalTests: [],
    };
    expect(run('', [...requirements], declared).errors).toEqual([]);
  });

  it('[NFR-MAINT-01] a test run outside ci.yml counts when declared and touched by the branch', () => {
    const review: ReviewFile = {
      reviews: [],
      externalTests: [
        {
          id: 'CAT-02',
          test: '[CAT-02] staging smoke test',
          file: 'apps/web/e2e/smoke.spec.ts',
          workflow: '.github/workflows/deploy-staging.yml',
        },
      ],
    };
    const changes = parseUnifiedDiff(diffTouching('apps/web/e2e/smoke.spec.ts', 1));
    const input = {
      requirements: [{ id: 'CAT-02', kind: 'controlled' as const }],
      known,
      tests,
      touched: touchedTests(tests, changes),
      changedFiles: new Set(changes.keys()),
      review,
    };

    expect(
      checkTask({ ...input, readFile: () => "it('[CAT-02] staging smoke test', …)" }).errors,
    ).toEqual([]);
    expect(checkTask({ ...input, readFile: () => 'renamed' }).errors).toHaveLength(1);
  });

  it('[NFR-MAINT-01] points to the missing report when a touched test file is not in the reports', () => {
    const changes = parseUnifiedDiff(diffTouching('apps/api/test/health.integration.test.ts', 4));
    const result = checkTask({
      requirements: [{ id: 'CAT-01', kind: 'controlled' }],
      known,
      tests: [],
      touched: new Set(),
      changedFiles: new Set(changes.keys()),
      readFile: () => "it('[CAT-01] health', …)",
      review: noReview,
    });

    expect(result.errors).toEqual([
      'CAT-01: no test named with this ID was added or modified by the branch; apps/api/test/health.integration.test.ts carries [CAT-01] but is not in the test reports (integration tests: run pnpm test:integration first)',
    ]);
  });

  it('[NFR-MAINT-01] points to pnpm test-storybook when a touched stories file is not in the reports', () => {
    const file = 'packages/ui/src/tokens/TokenPalette.stories.tsx';
    const changes = parseUnifiedDiff(diffTouching(file, 23));
    const result = checkTask({
      requirements: [{ id: 'NFR-A11Y-04', kind: 'controlled' }],
      known: new Set([...known, 'NFR-A11Y-04']),
      tests: [],
      touched: new Set(),
      changedFiles: new Set(changes.keys()),
      readFile: () => 'export const Default: Story = {};',
      review: noReview,
    });

    expect(result.errors).toEqual([
      `NFR-A11Y-04: no test named with this ID was added or modified by the branch; ${file} carries [NFR-A11Y-04] but is not in the test reports (story tests: run pnpm test-storybook first)`,
    ]);
  });

  it('[NFR-MAINT-01] an ID absent from requirements.json fails', () => {
    expect(run('', [{ id: 'CAT-99', kind: 'controlled' }]).errors).toEqual([
      'CAT-99: not an MVP requirement of specs/requirements.json',
    ]);
  });

  it('[NFR-MAINT-01] every test starts with known tags', () => {
    expect(checkTags(tests, known)).toEqual([
      'apps/api/src/maint.test.ts: "[CAT-1] typo in a tag": unknown tag [CAT-1]',
    ]);
    expect(
      checkTags(
        [{ file: 'a.test.ts', title: 'no tag at all', status: 'passed', passed: true }],
        known,
      ),
    ).toEqual(['a.test.ts: "no tag at all": no requirement or decision tag']);
  });
});
