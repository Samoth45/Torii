// `pnpm requirements`: specs/requirements.md → specs/requirements.json (generated, never edited by
// hand). Prints the total and fails when it differs from the coverage matrix of the backlog.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { TraceabilityError } from './errors.ts';
import { PATHS, REPO_ROOT } from './paths.ts';
import {
  backlogMatrixIds,
  compareWithBacklogMatrix,
  extractRequirements,
  renderRequirementsJson,
} from './requirements.ts';

const main = () => {
  const read = (path: string) => readFileSync(join(REPO_ROOT, path), 'utf8');
  const requirements = extractRequirements(read(PATHS.requirementsMd));
  const comparison = compareWithBacklogMatrix(requirements, backlogMatrixIds(read(PATHS.backlog)));
  writeFileSync(join(REPO_ROOT, PATHS.requirementsJson), renderRequirementsJson(requirements));

  const functional = requirements.filter(({ id }) => !id.startsWith('NFR-')).length;
  console.log(
    `${PATHS.requirementsJson}: ${requirements.length} MVP requirements (${functional} functional, ${requirements.length - functional} NFR)`,
  );
  const gaps = [
    ...comparison.missingFromMatrix.map(
      (id) => `${id}: extracted, absent from the coverage matrix of the backlog`,
    ),
    ...comparison.notExtracted.map(
      (id) => `${id}: in the coverage matrix of the backlog, not extracted as MVP`,
    ),
  ];
  if (gaps.length > 0) {
    throw new TraceabilityError(`gap with specs/backlog.md:\n  ${gaps.join('\n  ')}`);
  }
  console.log('Same requirements as the coverage matrix of specs/backlog.md.');
};

try {
  main();
} catch (error) {
  if (!(error instanceof TraceabilityError)) throw error;
  console.error(`pnpm requirements: ${error.message}`);
  process.exitCode = 1;
}
