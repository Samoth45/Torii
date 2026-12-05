// Test reports read by `pnpm traceability`: the JSON reporter of Vitest (unit and integration
// tests, and Storybook tests, which run on Vitest). Each package writes `test-results/*.json`
// (@torii/config/vitest). Playwright reports are added with the end-to-end tests.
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
        title: result.title,
        status: result.status,
        passed: result.status === 'passed',
      };
      return line === undefined ? test : { ...test, line };
    });
  });
};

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
        return readdirSync(folder)
          .filter((file) => file.endsWith('.json'))
          .map((file) => join(folder, file));
      } catch {
        return [];
      }
    });
  });

export const readReports = (repoRoot: string): TestCase[] =>
  findReportFiles(repoRoot).flatMap((path) => {
    try {
      return readVitestReport(JSON.parse(readFileSync(path, 'utf8')) as unknown, repoRoot);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new TraceabilityError(`${relative(repoRoot, path)}: ${reason}`);
    }
  });
