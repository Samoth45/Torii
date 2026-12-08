import { describe, expect, it } from 'vitest';

import { mapAnimeToTmdb } from './map-anime-to-tmdb.js';
import type {
  AnimeListsSource,
  MappedWork,
  TmdbLinkPlan,
  TmdbLinkStore,
  TmdbRunOutcome,
  WikidataKey,
  WikidataSource,
} from './ports.js';

class FakeLinkStore implements TmdbLinkStore {
  runs: TmdbRunOutcome[] = [];
  plans: TmdbLinkPlan[] = [];
  constructor(private readonly failing = false) {}
  startRun = () => Promise.resolve(7);
  finishRun = (_runId: number, outcome: TmdbRunOutcome) => {
    this.runs.push(outcome);
    return Promise.resolve();
  };
  datasetWorks = () =>
    Promise.resolve(
      new Map<string, MappedWork>([
        ['mal:900001', { workId: 'w1', type: 'TV', episodes: 12 }],
        ['anidb:900002', { workId: 'w2', type: 'TV', episodes: 12 }],
      ]),
    );
  writeLinks = (plan: TmdbLinkPlan) => {
    if (this.failing) return Promise.reject(new Error('database down'));
    this.plans.push(plan);
    return Promise.resolve({
      added: 2,
      updated: 0,
      deleted: 1,
      rowsByOrigin: { wikidata: 1, mapping: 1 },
    });
  };
}

const wikidata = (failingKey?: WikidataKey): WikidataSource & { keys: WikidataKey[] } => {
  const source = {
    keys: [] as WikidataKey[],
    statements: (key: WikidataKey) => {
      source.keys.push(key);
      return Promise.resolve(
        key === failingKey
          ? ({ ok: false, error: 'TMDB_SOURCE_UNAVAILABLE' } as const)
          : ({
              ok: true,
              value: key === 'mal' ? [{ key, value: '900001', item: 'Q900001', tv: 1001 }] : [],
            } as const),
      );
    },
  };
  return source;
};

const animeLists = (ok = true): AnimeListsSource & { reads: number } => {
  const source = {
    reads: 0,
    read: () => {
      source.reads += 1;
      return Promise.resolve(
        ok
          ? ({
              ok: true,
              value: {
                sha256: 'abc',
                entries: [
                  {
                    anidbId: '900002',
                    tmdbTv: 2002,
                    tmdbSeason: '1',
                    tmdbOffset: '',
                    tmdbMovies: [],
                  },
                ],
              },
            } as const)
          : ({ ok: false, error: 'TMDB_SOURCE_UNAVAILABLE' } as const),
      );
    },
  };
  return source;
};

describe('anime to TMDB mapping run', () => {
  it('[NFR-OPS-01] mapping run is recorded in job_runs with its counters', async () => {
    const store = new FakeLinkStore();
    const source = wikidata();
    const report = await mapAnimeToTmdb({
      wikidata: source,
      animeLists: animeLists(),
      store,
      animeListsEnabled: true,
    });
    expect(report.status).toBe('succeeded');
    expect(source.keys).toEqual(['mal', 'anilist', 'anidb']);
    expect(store.plans[0]?.wikidata?.map((link) => link.workId)).toEqual(['w1']);
    expect(store.plans[0]?.mapping?.map((link) => link.workId)).toEqual(['w2']);
    expect(store.runs).toEqual([
      {
        status: 'succeeded',
        counters: {
          wikidata_statements: 1,
          wikidata_conflicts_resolved_by_type: 0,
          wikidata_conflicts_ignored: 0,
          wikidata_conflicts_ignored_sample: [],
          anime_lists: 'enabled',
          anime_lists_entries: 1,
          multiple_movies: 0,
          season_zero_movies_skipped: 0,
          mapping_conflicts_resolved_by_type: 0,
          mapping_conflicts_ignored: 0,
          mapping_conflicts_ignored_sample: [],
          added: 2,
          updated: 0,
          deleted: 1,
          failed_sources: [],
          rows_wikidata: 1,
          rows_mapping: 1,
        },
      },
    ]);
  });

  it('[D-41] a source not read in full keeps its rows and fails the run', async () => {
    const store = new FakeLinkStore();
    const source = wikidata('anilist');
    const report = await mapAnimeToTmdb({
      wikidata: source,
      animeLists: animeLists(),
      store,
      animeListsEnabled: true,
    });
    expect(source.keys).toEqual(['mal', 'anilist']);
    expect(store.plans[0]).toMatchObject({ wikidata: null, animeListsEnabled: true });
    expect(store.plans[0]?.mapping).toHaveLength(1);
    expect(report).toMatchObject({ status: 'failed', error: 'TMDB_SOURCE_UNAVAILABLE' });
    expect(store.runs[0]?.counters).toMatchObject({ failed_sources: ['wikidata'] });

    const other = new FakeLinkStore();
    await mapAnimeToTmdb({
      wikidata: wikidata(),
      animeLists: animeLists(false),
      store: other,
      animeListsEnabled: true,
    });
    expect(other.plans[0]).toMatchObject({ mapping: null, animeListsEnabled: true });
    expect(other.runs[0]).toMatchObject({
      status: 'failed',
      counters: { failed_sources: ['anime_lists'] },
    });
  });

  it('[D-41] Anime-Lists disabled is not downloaded and its rows go', async () => {
    const store = new FakeLinkStore();
    const lists = animeLists();
    const report = await mapAnimeToTmdb({
      wikidata: wikidata(),
      animeLists: lists,
      store,
      animeListsEnabled: false,
    });
    expect(report.status).toBe('succeeded');
    expect(lists.reads).toBe(0);
    expect(store.plans[0]).toMatchObject({ mapping: null, animeListsEnabled: false });
    expect(store.runs[0]?.counters).toMatchObject({ anime_lists: 'disabled' });
  });

  it('[NFR-OPS-01] an unexpected error fails the mapping run with its code', async () => {
    const store = new FakeLinkStore(true);
    const report = await mapAnimeToTmdb({
      wikidata: wikidata(),
      animeLists: animeLists(),
      store,
      animeListsEnabled: true,
    });
    expect(report).toMatchObject({ status: 'failed', error: 'TMDB_MAPPING_FAILED' });
    expect(report.cause).toBeInstanceOf(Error);
    expect(store.runs).toMatchObject([{ status: 'failed', error: 'TMDB_MAPPING_FAILED' }]);
  });
});
