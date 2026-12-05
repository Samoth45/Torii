import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { buildMatrix, renderMatrix } from './matrix.ts';
import { readVitestReport } from './reports.ts';
import { extractRequirements } from './requirements.ts';

const fixture = (name: string) => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
const requirements = extractRequirements(fixture('requirements.md'));
const tests = readVitestReport(JSON.parse(fixture('vitest-report.json')) as unknown, '/repo');

describe('global matrix', () => {
  it('[NFR-MAINT-01] global matrix lists uncovered requirements', () => {
    const rows = buildMatrix(requirements, tests, {
      reviews: [{ id: 'CAT-02', task: 'T-001', link: 'https://github.com/o/r/pull/1' }],
      externalTests: [],
    });

    expect(rows.map(({ id, status }) => ({ id, status }))).toEqual([
      { id: 'CAT-01', status: 'tested' },
      { id: 'CAT-02', status: 'review' },
      // Only a failing test.
      { id: 'NFR-SEC-01', status: 'failing' },
      // Only a skipped test, and a decision-tagged test that mentions it: not covered.
      { id: 'NFR-MAINT-01', status: 'missing' },
    ]);

    const markdown = renderMatrix(rows);
    expect(markdown).toContain('2 / 4 MVP requirements covered');
    expect(markdown).toMatch(/## Not covered\n\n- NFR-SEC-01 .*\n- NFR-MAINT-01 /);
    expect(markdown).toContain(
      '| CAT-01 | Fiche anime | tested | [CAT-01] shows the anime details |',
    );
  });

  it('[NFR-MAINT-01] a declared test outside ci.yml covers its requirement', () => {
    const rows = buildMatrix(requirements, [], {
      reviews: [],
      externalTests: [
        {
          id: 'CAT-01',
          test: '[CAT-01] smoke',
          file: 'e2e/smoke.spec.ts',
          workflow: '.github/workflows/deploy-staging.yml',
        },
      ],
    });

    expect(rows[0]).toEqual({
      id: 'CAT-01',
      title: 'Fiche anime',
      status: 'external',
      tests: ['[CAT-01] smoke (.github/workflows/deploy-staging.yml)'],
    });
  });
});
