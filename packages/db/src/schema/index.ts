// Drizzle schema (specs 2.1, D-20): every table lives in the Postgres schema `app`.
// Tables are added by the tasks that need them (new-migration skill).
export { app } from './app.js';
export {
  adultOverrides,
  animeDatasetEntries,
  animeDatasetLoadDead,
  animeDatasetLoadEntries,
  animeDatasetScores,
  animeTitleSearch,
  animeTmdbLinks,
  catalogCorrections,
  externalIds,
  mangaSnapshots,
  mediaTypes,
  tagClassifications,
  tagCorpus,
  tagFrequencies,
  works,
} from './catalog.js';
export { jobRuns, serverErrors } from './operations.js';
