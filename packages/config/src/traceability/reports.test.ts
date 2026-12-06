import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { readReport } from './reports.ts';

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8')) as unknown;

describe('test reports', () => {
  it('[NFR-MAINT-01] Playwright reports are read with their file, line and status', () => {
    expect(readReport(fixture('playwright-report.json'), '/repo')).toEqual([
      {
        file: 'apps/web/e2e/sentry.e2e.ts',
        title: '[NFR-RGPD-07] browser storage stays empty after an error',
        status: 'passed',
        passed: true,
        line: 12,
      },
      {
        file: 'apps/web/e2e/sentry.e2e.ts',
        title: '[CAT-01] a failing test',
        status: 'failed',
        passed: false,
        line: 30,
      },
      {
        file: 'apps/web/e2e/sentry.e2e.ts',
        title: '[NFR-SEC-01] a skipped test',
        status: 'skipped',
        passed: false,
        line: 40,
      },
    ]);
  });

  it('[NFR-MAINT-01] Vitest reports are still read', () => {
    expect(readReport(fixture('vitest-report.json'), '/repo').length).toBeGreaterThan(0);
  });
});
