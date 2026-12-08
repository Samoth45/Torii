import { describe, expect, it } from 'vitest';

import type { ImportReport } from './import-dataset.js';
import type { TmdbMappingReport } from './map-anime-to-tmdb.js';
import { runWeekly } from './weekly-run.js';

const steps = (dataset: ImportReport, mapping: TmdbMappingReport) => {
  const order: string[] = [];
  return {
    order,
    importDataset: () => {
      order.push('dataset');
      return Promise.resolve(dataset);
    },
    mapAnimeToTmdb: () => {
      order.push('mapping');
      return Promise.resolve(mapping);
    },
  };
};

const ok: TmdbMappingReport = { status: 'succeeded', counters: {} };

describe('weekly run', () => {
  it('[SRC-01] a failed import is signaled by a failing run, the TMDB mapping still runs', async () => {
    const run = steps({ status: 'failed', counters: {}, error: 'DATASET_DIGEST_MISMATCH' }, ok);
    const report = await runWeekly(run);
    expect(run.order).toEqual(['dataset', 'mapping']);
    expect(report.exitCode).toBe(1);
  });

  it('[SRC-01] a release already imported still runs the TMDB mapping and succeeds', async () => {
    const run = steps({ status: 'succeeded', counters: { skipped: true } }, ok);
    expect((await runWeekly(run)).exitCode).toBe(0);
    expect(run.order).toEqual(['dataset', 'mapping']);
    const failingMapping = steps(
      { status: 'succeeded', counters: { skipped: true } },
      { status: 'failed', counters: {}, error: 'TMDB_SOURCE_UNAVAILABLE' },
    );
    expect((await runWeekly(failingMapping)).exitCode).toBe(1);
  });
});
