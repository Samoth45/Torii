// The weekly run (specs 6.5, 8.1): the dataset import, then the anime → TMDB mapping, which runs
// whatever the import gave (release already imported, failure). A failure of either exits non-zero:
// the workflow fails and GitHub alerts the administrator (SRC-01 CA2, NFR-OPS-01).
import type { ImportReport } from './import-dataset.js';
import type { TmdbMappingReport } from './map-anime-to-tmdb.js';

export interface WeeklyRunSteps {
  readonly importDataset: () => Promise<ImportReport>;
  readonly mapAnimeToTmdb: () => Promise<TmdbMappingReport>;
}

export interface WeeklyRunReport {
  readonly dataset: ImportReport;
  readonly mapping: TmdbMappingReport;
  readonly exitCode: 0 | 1;
}

export const runWeekly = async (steps: WeeklyRunSteps): Promise<WeeklyRunReport> => {
  const dataset = await steps.importDataset();
  const mapping = await steps.mapAnimeToTmdb();
  const exitCode = dataset.status === 'succeeded' && mapping.status === 'succeeded' ? 0 : 1;
  return { dataset, mapping, exitCode };
};
