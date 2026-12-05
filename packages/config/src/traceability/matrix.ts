// Global matrix (specs 10): MVP requirements × tests → traceability.md, a CI artifact. A warning
// until M10, blocking with `--strict` (T-1003).
import type { TestCase } from './reports.ts';
import type { Requirement } from './requirements.ts';
import type { ReviewFile } from './review.ts';
import { parseTags } from './tags.ts';

/** tested: a passing test · review / external: review-requirements.json · failing: tests, none passing. */
export type CoverageStatus = 'tested' | 'review' | 'external' | 'failing' | 'missing';

export interface MatrixRow {
  readonly id: string;
  readonly title: string;
  readonly status: CoverageStatus;
  readonly tests: string[];
}

const COVERED: ReadonlySet<CoverageStatus> = new Set(['tested', 'review', 'external']);

export const buildMatrix = (
  requirements: readonly Requirement[],
  tests: readonly TestCase[],
  review: ReviewFile,
): MatrixRow[] => {
  const known = new Set(requirements.map(({ id }) => id));
  const byId = new Map<string, TestCase[]>();
  for (const test of tests) {
    for (const id of parseTags(test.title, known).requirements) {
      byId.set(id, [...(byId.get(id) ?? []), test]);
    }
  }
  return requirements.map(({ id, title }): MatrixRow => {
    const tagged = byId.get(id) ?? [];
    const passing = tagged.filter((test) => test.passed);
    if (passing.length > 0)
      return { id, title, status: 'tested', tests: passing.map((t) => t.title) };
    const reviewed = review.reviews.filter((entry) => entry.id === id);
    if (reviewed.length > 0)
      return { id, title, status: 'review', tests: reviewed.map((e) => e.link) };
    const external = review.externalTests.filter((entry) => entry.id === id);
    if (external.length > 0) {
      return {
        id,
        title,
        status: 'external',
        tests: external.map((e) => `${e.test} (${e.workflow})`),
      };
    }
    if (tagged.some((test) => test.status === 'failed')) {
      return { id, title, status: 'failing', tests: tagged.map((t) => `${t.title} (${t.status})`) };
    }
    return { id, title, status: 'missing', tests: [] };
  });
};

export const uncovered = (rows: readonly MatrixRow[]): MatrixRow[] =>
  rows.filter((row) => !COVERED.has(row.status));

const cell = (text: string) => text.replaceAll('|', '\\|');

export const renderMatrix = (rows: readonly MatrixRow[]): string => {
  const missing = uncovered(rows);
  const lines = [
    '# Traceability matrix',
    '',
    `${rows.length - missing.length} / ${rows.length} MVP requirements covered (specs 10, NFR-MAINT-01).`,
    '',
    '## Not covered',
    '',
    ...(missing.length === 0
      ? ['None.']
      : missing.map((row) => `- ${row.id} (${row.status}): ${row.title}`)),
    '',
    '## Requirements',
    '',
    '| Requirement | Title | Status | Tests |',
    '| --- | --- | --- | --- |',
    ...rows.map(
      (row) =>
        `| ${row.id} | ${cell(row.title)} | ${row.status} | ${cell(row.tests.join('<br>'))} |`,
    ),
    '',
  ];
  return lines.join('\n');
};
