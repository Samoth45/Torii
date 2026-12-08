import { join } from 'node:path';

/** Repository root: packages/config/src/traceability → ../../../.. */
export const REPO_ROOT = join(import.meta.dirname, '..', '..', '..', '..');

export const PATHS = {
  requirementsMd: 'specs/requirements.md',
  requirementsJson: 'specs/requirements.json',
  backlog: 'specs/backlog.md',
  review: 'specs/review-requirements.json',
  /** CI artifact (T-109), not committed. */
  matrix: 'test-results/traceability.md',
} as const;
