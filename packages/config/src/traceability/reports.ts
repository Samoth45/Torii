// Test reports read by `pnpm traceability`: the JSON reporter of Vitest (unit and integration
// tests, and Storybook tests, which run on Vitest) and of Playwright (end-to-end tests, T-110).
// Each package writes `test-results/*.json` (@torii/config/vitest, apps/web/playwright.config.ts).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { TraceabilityError } from './errors.ts';

export interface TestCase {
  /** Path from the repository root. */
  readonly file: string;
  readonly title: string;
  readonly status: string;
  readonly passed: boolean;
  /** Line of the test in its file (Vitest `includeTaskLocation`). */
  readonly line?: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/**
 * Story tests (`@storybook/addon-vitest`, T-202) are named after the story (`Default`, `Loading`).
 * Each one renders the story, runs its `play` function and fails on an axe violation: it verifies
 * the documented states (NFR-MAINT-06) and automated accessibility (NFR-A11Y-04) (specs 10).
 * A story whose `play` verifies a requirement is named after it (`[PREF-04] theme toggle switches
 * themes`): its tags are joined to these, so that they stay at the start of the title (T-203).
 */
export const STORY_TAGS = '[NFR-MAINT-06][NFR-A11Y-04]';

export const isStoryFile = (file: string): boolean => file.endsWith('.stories.tsx');

const storyTitle = (title: string): string =>
  title.startsWith('[') ? `${STORY_TAGS}${title}` : `${STORY_TAGS} ${title}`;

export const readVitestReport = (report: unknown, repoRoot: string): TestCase[] => {
  if (!isRecord(report) || !Array.isArray(report.testResults)) {
    throw new TraceabilityError('not a Vitest JSON report (no testResults)');
  }
  return report.testResults.flatMap((suite: unknown) => {
    if (
      !isRecord(suite) ||
      typeof suite.name !== 'string' ||
      !Array.isArray(suite.assertionResults)
    ) {
      throw new TraceabilityError('not a Vitest JSON report (invalid test file entry)');
    }
    const file = relative(repoRoot, suite.name).split('\\').join('/');
    return suite.assertionResults.map((result: unknown): TestCase => {
      if (
        !isRecord(result) ||
        typeof result.title !== 'string' ||
        typeof result.status !== 'string'
      ) {
        throw new TraceabilityError(`${file}: invalid test entry in the report`);
      }
      const location = result.location;
      const line =
        isRecord(location) && typeof location.line === 'number' ? location.line : undefined;
      const test = {
        file,
        title: isStoryFile(file) ? storyTitle(result.title) : result.title,
        status: result.status,
        passed: result.status === 'passed',
      };
      return line === undefined ? test : { ...test, line };
    });
  });
};

interface PlaywrightSuite {
  readonly specs?: unknown;
  readonly suites?: unknown;
}

/** Playwright JSON reporter: nested suites, each spec with its file (relative to `rootDir`). */
export const readPlaywrightReport = (report: unknown, repoRoot: string): TestCase[] => {
  if (!isRecord(report) || !isRecord(report.config) || !Array.isArray(report.suites)) {
    throw new TraceabilityError('not a Playwright JSON report (no config or suites)');
  }
  const rootDir = report.config.rootDir;
  if (typeof rootDir !== 'string') {
    throw new TraceabilityError('not a Playwright JSON report (no config.rootDir)');
  }
  const walk = (suite: PlaywrightSuite): TestCase[] => [
    ...(Array.isArray(suite.specs) ? suite.specs : []).map((spec: unknown): TestCase => {
      if (
        !isRecord(spec) ||
        typeof spec.title !== 'string' ||
        typeof spec.file !== 'string' ||
        typeof spec.ok !== 'boolean' ||
        !Array.isArray(spec.tests)
      ) {
        throw new TraceabilityError('invalid Playwright spec entry in the report');
      }
      const statuses = spec.tests.map((test: unknown) =>
        isRecord(test) && typeof test.status === 'string' ? test.status : 'unknown',
      );
      // Playwright statuses: expected, unexpected, flaky, skipped.
      const status = statuses.includes('skipped')
        ? 'skipped'
        : spec.ok && statuses.every((s) => s === 'expected')
          ? 'passed'
          : 'failed';
      const file = relative(repoRoot, join(rootDir, spec.file)).split('\\').join('/');
      const test = { file, title: spec.title, status, passed: status === 'passed' };
      return typeof spec.line === 'number' ? { ...test, line: spec.line } : test;
    }),
    ...(Array.isArray(suite.suites) ? suite.suites : []).flatMap((child: unknown) =>
      isRecord(child) ? walk(child) : [],
    ),
  ];
  return report.suites.flatMap((suite: unknown) => (isRecord(suite) ? walk(suite) : []));
};

/** Playwright reports carry `config` and `suites`, Vitest reports `testResults`. */
export const readReport = (report: unknown, repoRoot: string): TestCase[] =>
  isRecord(report) && 'suites' in report && 'config' in report
    ? readPlaywrightReport(report, repoRoot)
    : readVitestReport(report, repoRoot);

const WORKSPACES = ['apps', 'packages'];

/** `apps/*\/test-results/*.json` and `packages/*\/test-results/*.json`. */
export const findReportFiles = (repoRoot: string): string[] =>
  WORKSPACES.flatMap((workspace) => {
    const base = join(repoRoot, workspace);
    let packages: string[];
    try {
      packages = readdirSync(base);
    } catch {
      return [];
    }
    return packages.flatMap((name) => {
      const folder = join(base, name, 'test-results');
      try {
        return (
          readdirSync(folder)
            // Dot files are not reports (Playwright's .last-run.json).
            .filter((file) => file.endsWith('.json') && !file.startsWith('.'))
            .map((file) => join(folder, file))
        );
      } catch {
        return [];
      }
    });
  });

export const readReports = (repoRoot: string): TestCase[] =>
  findReportFiles(repoRoot).flatMap((path) => {
    try {
      return readReport(JSON.parse(readFileSync(path, 'utf8')) as unknown, repoRoot);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new TraceabilityError(`${relative(repoRoot, path)}: ${reason}`);
    }
  });
