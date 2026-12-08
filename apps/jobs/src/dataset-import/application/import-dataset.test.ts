import { describe, expect, it } from 'vitest';

import type { LoadEntry } from './dataset-line.js';
import { importDataset } from './import-dataset.js';
import type {
  DatasetFile,
  DatasetSource,
  DeadEntriesProvider,
  ApplyCounts,
  ImportStore,
  RunOutcome,
  SourceResult,
} from './ports.js';

const metadata = (release: string): string =>
  JSON.stringify({
    $schema: `https://raw.githubusercontent.com/cedya77/anime-offline-database/refs/tags/${release}/schemas/anime-offline-database.jsonl.schema.json`,
    lastUpdate: '2026-11-22',
  });

const line = (id: number, urls: readonly string[] = []): string =>
  JSON.stringify({
    sources: [`https://myanimelist.net/anime/${id}`, ...urls],
    title: `Title ${id}`,
    picture: 'https://cdn.myanimelist.net/a.jpg',
    thumbnail: 'https://cdn.myanimelist.net/at.jpg',
    relatedAnime: [],
  });

const APPLIED: ApplyCounts = {
  added: 1,
  changed: 2,
  unchanged: 3,
  merged: 4,
  retired: 5,
  retiredConfirmedDead: 2,
  reactivated: 1,
  scoresUpdated: 6,
};

class FakeStore implements ImportStore {
  runs: RunOutcome[] = [];
  entries: LoadEntry[] = [];
  batches = 0;
  dead = new Map<string, readonly string[]>();
  clears = 0;
  diffs = 0;
  applied: string[] = [];
  constructor(private readonly lastRelease: string | null = null) {}
  startRun = () => Promise.resolve(1);
  finishRun = (_runId: number, outcome: RunOutcome) => {
    this.runs.push(outcome);
    return Promise.resolve();
  };
  lastImportedRelease = () => Promise.resolve(this.lastRelease);
  clearWorkTables = () => {
    this.clears += 1;
    return Promise.resolve();
  };
  loadEntries = (entries: readonly LoadEntry[]) => {
    this.batches += 1;
    this.entries.push(...entries);
    return Promise.resolve();
  };
  loadDeadEntries = (source: string, raws: readonly string[]) => {
    this.dead.set(source, raws);
    return Promise.resolve();
  };
  applyRelease = (release: string) => {
    this.diffs += 1;
    this.applied.push(release);
    return Promise.resolve(APPLIED);
  };
  databaseSize = () => Promise.resolve(123_456);
}

const source = (
  lines: readonly string[],
  options: { digest?: boolean; missing?: DeadEntriesProvider | 'entries' } = {},
): DatasetSource & { read: number } => {
  const fake = {
    read: 0,
    openEntries: (): Promise<SourceResult<DatasetFile>> =>
      Promise.resolve(
        options.missing === 'entries'
          ? { ok: false, error: 'DATASET_ASSET_MISSING' }
          : {
              ok: true,
              value: {
                lines: () =>
                  ReadableStream.from(
                    (function* () {
                      for (const item of lines) {
                        fake.read += 1;
                        yield item;
                      }
                    })(),
                  ),
                digestMatches: () => options.digest ?? true,
              },
            },
      ),
    deadEntries: (provider: DeadEntriesProvider): Promise<SourceResult<readonly string[]>> =>
      Promise.resolve(
        options.missing === provider
          ? { ok: false, error: 'DATASET_ASSET_MISSING' }
          : { ok: true, value: [`${provider.length}`] },
      ),
  };
  return fake;
};

describe('dataset import run', () => {
  it('[NFR-OPS-01] import run is recorded in job_runs with its counters', async () => {
    const store = new FakeStore('2026-46');
    const report = await importDataset({
      source: source([metadata('2026-47'), line(1), '', line(2), '']),
      store,
    });
    expect(report.status).toBe('succeeded');
    expect(store.runs).toEqual([
      {
        status: 'succeeded',
        counters: {
          release: '2026-47',
          last_update: '2026-11-22',
          skipped: false,
          lines: 2,
          urls: 2,
          unmatched_urls: 0,
          unknown_image_hosts: 0,
          unknown_image_host_names: [],
          dead_entries: 5,
          added: 1,
          changed: 2,
          unchanged: 3,
          merged: 4,
          retired: 5,
          retired_confirmed_dead: 2,
          reactivated: 1,
          scores_updated: 6,
          database_size_bytes: 123_456,
        },
      },
    ]);
    expect(store.applied).toEqual(['2026-47']);
    expect(store.dead.get('mal')).toEqual(['11']);
    expect(store.dead.get('ann')).toEqual(['16']);
    expect(store.clears).toBe(2);
  });

  it('[SRC-01] a release already imported writes nothing in the dataset', async () => {
    const store = new FakeStore('2026-47');
    const fake = source([metadata('2026-47'), line(1), line(2)]);
    const report = await importDataset({ source: fake, store });
    expect(report.status).toBe('succeeded');
    expect(store.runs[0]?.counters).toEqual({
      release: '2026-47',
      last_update: '2026-11-22',
      skipped: true,
    });
    expect(fake.read).toBe(1);
    expect(store.entries).toEqual([]);
    expect(store.diffs).toBe(0);
  });

  it('[SRC-01] lines are loaded in batches of 1 000', async () => {
    const store = new FakeStore();
    const lines = Array.from({ length: 2_500 }, (_, index) => line(index + 1));
    await importDataset({ source: source([metadata('2026-47'), ...lines]), store });
    expect(store.batches).toBe(3);
    expect(store.entries.map((entry) => entry.lineNo).slice(0, 2)).toEqual([1, 2]);
    expect(store.entries.at(-1)?.lineNo).toBe(2_500);
  });

  it('[SRC-01] unrecognized URLs above 0.1 % fail the import before the differences', async () => {
    const store = new FakeStore();
    const lines = Array.from({ length: 999 }, (_, index) => line(index + 1));
    const ok = await importDataset({
      source: source([metadata('2026-47'), ...lines, line(1000, ['https://kitsu.io/anime/1'])]),
      store,
    });
    expect(ok.status).toBe('succeeded');
    expect(store.runs[0]?.counters).toMatchObject({ urls: 1001, unmatched_urls: 1 });

    const failing = new FakeStore();
    const report = await importDataset({
      source: source([
        metadata('2026-47'),
        ...lines,
        line(1000, ['https://kitsu.io/anime/1', 'https://kitsu.io/anime/2']),
      ]),
      store: failing,
    });
    expect(report).toMatchObject({ status: 'failed', error: 'DATASET_UNMATCHED_URLS' });
    expect(failing.runs[0]).toMatchObject({
      status: 'failed',
      error: 'DATASET_UNMATCHED_URLS',
      counters: { unmatched_urls: 2, urls: 1002 },
    });
    expect(failing.diffs).toBe(0);
  });

  it('[SRC-01] a digest mismatch, a missing asset or a bad metadata line fail the run', async () => {
    const cases = [
      [source([metadata('2026-47'), line(1)], { digest: false }), 'DATASET_DIGEST_MISMATCH'],
      [source([], { missing: 'entries' }), 'DATASET_ASSET_MISSING'],
      [source([metadata('2026-47'), line(1)], { missing: 'kitsu' }), 'DATASET_ASSET_MISSING'],
      [source([line(1)]), 'DATASET_METADATA_INVALID'],
      [source([metadata('2026-47'), '{"title":1}']), 'DATASET_IMPORT_FAILED'],
    ] as const;
    for (const [fake, error] of cases) {
      const store = new FakeStore();
      const report = await importDataset({ source: fake, store });
      expect(report, error).toMatchObject({ status: 'failed', error });
      expect(store.runs, error).toMatchObject([{ status: 'failed', error }]);
      expect(store.diffs, error).toBe(0);
    }
  });
});
