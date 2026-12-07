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

  it('[NFR-MAINT-01] story tests carry the requirements every story verifies', () => {
    const report = {
      testResults: [
        {
          name: '/repo/packages/ui/src/tokens/TokenPalette.stories.tsx',
          assertionResults: [
            { title: 'Default', status: 'passed', location: { line: 14, column: 1 } },
          ],
        },
        {
          name: '/repo/packages/ui/scripts/tokens/generate.test.ts',
          assertionResults: [{ title: '[UI-02] tokens match', status: 'passed' }],
        },
      ],
    };

    expect(readReport(report, '/repo')).toEqual([
      {
        file: 'packages/ui/src/tokens/TokenPalette.stories.tsx',
        title: '[NFR-MAINT-06][NFR-A11Y-04] Default',
        status: 'passed',
        passed: true,
        line: 14,
      },
      {
        file: 'packages/ui/scripts/tokens/generate.test.ts',
        title: '[UI-02] tokens match',
        status: 'passed',
        passed: true,
      },
    ]);
  });

  it('[NFR-MAINT-01] a story named after a requirement adds it to the story tags', () => {
    const report = {
      testResults: [
        {
          name: '/repo/packages/ui/src/components/ThemeToggle/ThemeToggle.stories.tsx',
          assertionResults: [
            { title: '[PREF-04] theme toggle switches themes', status: 'passed' },
            { title: 'Light', status: 'passed' },
          ],
        },
      ],
    };

    expect(readReport(report, '/repo').map(({ title }) => title)).toEqual([
      '[NFR-MAINT-06][NFR-A11Y-04][PREF-04] theme toggle switches themes',
      '[NFR-MAINT-06][NFR-A11Y-04] Light',
    ]);
  });
});
