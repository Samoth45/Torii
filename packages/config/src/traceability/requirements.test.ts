import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { backlogMatrixIds, compareWithBacklogMatrix, extractRequirements } from './requirements.ts';
import { TraceabilityError } from './errors.ts';

const fixture = (name: string) => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');

describe('pnpm requirements', () => {
  it('[NFR-MAINT-01] extracts MVP functional requirements and every NFR, without later, retired or CTR ones', () => {
    const requirements = extractRequirements(fixture('requirements.md'));

    expect(requirements).toEqual([
      { id: 'CAT-01', title: 'Fiche anime', priority: 'MVP' },
      { id: 'CAT-02', title: 'Personnages', priority: 'MVP (non bloquant)' },
      { id: 'NFR-SEC-01', title: 'identifiant de session en cookie HttpOnly.', priority: 'MVP' },
      { id: 'NFR-MAINT-01', title: 'Traçabilité', priority: 'MVP' },
    ]);
  });

  it('[NFR-MAINT-01] relies on the written rule that NFRs apply to the MVP', () => {
    const withoutRule = fixture('requirements.md').replace(
      "Toutes les exigences non fonctionnelles (NFR-*) s'appliquent au MVP.",
      '',
    );

    expect(() => extractRequirements(withoutRule)).toThrow(TraceabilityError);
  });

  it('[NFR-MAINT-01] refuses a requirement defined twice', () => {
    const twice = `${fixture('requirements.md')}\n**CAT-01 — Encore** · **MVP**\n`;

    expect(() => extractRequirements(twice)).toThrow(/CAT-01/);
  });

  it('[NFR-MAINT-01] compares the extraction with the coverage matrix of the backlog', () => {
    const requirements = extractRequirements(fixture('requirements.md'));
    const matrix = backlogMatrixIds(fixture('backlog.md'));

    expect(matrix).toEqual(['CAT-01', 'CAT-02', 'NFR-SEC-01', 'NFR-MAINT-01']);
    expect(compareWithBacklogMatrix(requirements, matrix)).toEqual({
      missingFromMatrix: [],
      notExtracted: [],
    });
    expect(compareWithBacklogMatrix(requirements, ['CAT-01', 'DISPO-04'])).toEqual({
      missingFromMatrix: ['CAT-02', 'NFR-SEC-01', 'NFR-MAINT-01'],
      notExtracted: ['DISPO-04'],
    });
  });
});
