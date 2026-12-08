import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { createDbClient } from '@torii/db';
import type { DbClient } from '@torii/db';
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { parseEntryLine } from '../application/dataset-line.js';
import { importDataset } from '../application/import-dataset.js';
import type { DatasetSource } from '../application/ports.js';
import { planDifferences } from './differences.js';
import { PostgresImportStore } from './postgres-import-store.js';

const FIXTURE = new URL('../../../test/fixtures/dataset/release-2026-48.jsonl', import.meta.url);

let database: TestDatabase;
let admin: postgres.Sql;
let client: DbClient;
let store: PostgresImportStore;

beforeAll(async () => {
  database = await startTestDatabase();
  admin = postgres(database.url, { max: 1, onnotice: () => {} });
  client = createDbClient({ kind: 'import', url: database.urlFor('app_import') });
  store = new PostgresImportStore(client.db);
});

afterAll(async () => {
  await client?.close();
  await admin?.end();
  await database?.stop();
});

beforeEach(async () => {
  await admin`truncate app.works, app.job_runs, app.anime_dataset_load_entries,
    app.anime_dataset_load_dead cascade`;
});

let createdAt = Date.parse('2026-01-01T00:00:00Z');

/** A dataset work of the catalog, with its entry and `dataset` identifiers (`source:value`). */
const work = async (
  ids: readonly string[],
  options: { fingerprint?: string; state?: string } = {},
): Promise<string> => {
  const id = randomUUID();
  createdAt += 60_000;
  await admin`insert into app.works (id, media_type, origin, state, created_at)
    values (${id}, 'anime', 'anime_dataset', ${options.state ?? 'active'}, ${new Date(createdAt)})`;
  await admin`insert into app.anime_dataset_entries (work_id, default_title, sources, fingerprint, release)
    values (${id}, 'Title', '{}', ${options.fingerprint ?? 'old'}, '2026-47')`;
  for (const sourceId of ids) {
    const [source, value] = sourceId.split(':');
    await admin`insert into app.external_ids (work_id, media_type, source, value, origin)
      values (${id}, 'anime', ${source ?? ''}, ${value ?? ''}, 'dataset')`;
  }
  return id;
};

/** A loaded line whose `sources` give these `source:value` pairs. */
const line = (lineNo: number, ids: readonly string[]) => {
  const hosts: Record<string, string> = {
    mal: 'myanimelist.net',
    anidb: 'anidb.net',
    anilist: 'anilist.co',
    kitsu: 'kitsu.app',
  };
  const urls = ids.map((sourceId) => {
    const [source = '', value] = sourceId.split(':');
    return `https://${hosts[source] ?? source}/anime/${value}`;
  });
  return parseEntryLine(JSON.stringify({ title: `Line ${lineNo}`, sources: urls }), lineNo).entry;
};

interface Plan {
  lines: { line_no: number; work_id: string; kind: string }[];
  gone: { work_id: string; merged_into: string | null }[];
}

/** Runs the differences in a transaction and returns the planned rows, then rolls back. */
const plan = async (): Promise<Plan> => {
  let result: Plan = { lines: [], gone: [] };
  await client.db
    .transaction(async (tx) => {
      await planDifferences(tx);
      const lines = await tx.execute<Plan['lines'][number]>(
        sql`select line_no, work_id::text, kind from import_lines order by line_no`,
      );
      const gone = await tx.execute<Plan['gone'][number]>(
        sql`select work_id::text, merged_into::text from import_gone order by work_id`,
      );
      result = { lines: [...lines], gone: [...gone] };
      tx.rollback();
    })
    .catch(() => undefined);
  return result;
};

describe('differences between the release and the catalog', () => {
  it('[SRC-01] unchanged entry is not rewritten: lines are sorted into new, changed and unchanged', async () => {
    const same = line(1, ['mal:1', 'anidb:1']);
    const unchanged = await work(['mal:1', 'anidb:1'], { fingerprint: same.fingerprint });
    const changed = await work(['mal:2']);
    await store.loadEntries([same, line(2, ['mal:2']), line(3, ['mal:3'])]);
    const { lines, gone } = await plan();
    expect(lines).toMatchObject([
      { line_no: 1, work_id: unchanged, kind: 'unchanged' },
      { line_no: 2, work_id: changed, kind: 'changed' },
      { line_no: 3, kind: 'new' },
    ]);
    expect([unchanged, changed]).not.toContain(lines[2]?.work_id);
    expect(gone).toEqual([]);
    expect(await store.computeDifferences()).toMatchObject({ added: 1, changed: 1, unchanged: 1 });
  });

  it('[SRC-01] dataset split keeps the work on the line with the same MAL id', async () => {
    const split = await work(['mal:10', 'anidb:10', 'kitsu:10']);
    // Line 1 shares two identifiers, line 2 only the MAL one: the work follows line 2.
    await store.loadEntries([line(1, ['anidb:10', 'kitsu:10', 'mal:11']), line(2, ['mal:10'])]);
    const { lines, gone } = await plan();
    expect(lines.map((row) => [row.line_no, row.work_id === split, row.kind])).toEqual([
      [1, false, 'new'],
      [2, true, 'changed'],
    ]);
    expect(gone).toEqual([]);
  });

  it('[SRC-01] dataset split without a MAL id keeps the work on the line sharing the most ids', async () => {
    const split = await work(['anidb:20', 'kitsu:20', 'anilist:20']);
    await store.loadEntries([line(1, ['anidb:20']), line(2, ['kitsu:20', 'anilist:20'])]);
    const { lines } = await plan();
    expect(lines.map((row) => [row.line_no, row.work_id === split, row.kind])).toEqual([
      [1, false, 'new'],
      [2, true, 'changed'],
    ]);
  });

  it('[SRC-01] dataset merge gives the line to the oldest work and merges the other into it', async () => {
    const oldest = await work(['mal:30']);
    const newer = await work(['mal:31']);
    await store.loadEntries([line(1, ['mal:30', 'mal:31'])]);
    const { lines, gone } = await plan();
    expect(lines).toEqual([{ line_no: 1, work_id: oldest, kind: 'changed' }]);
    expect(gone).toEqual([{ work_id: newer, merged_into: oldest }]);
    expect(await store.computeDifferences()).toMatchObject({ merged: 1, retired: 0 });
  });

  it('[SRC-01] removed dataset entry is detected as retired, confirmed by the dead entries', async () => {
    const removed = await work(['kitsu:40']);
    const dead = await work(['mal:41']);
    await work(['mal:42'], { state: 'retired' });
    await store.loadEntries([line(1, ['mal:43'])]);
    await store.loadDeadEntries('mal', ['41', '41']);
    const { gone } = await plan();
    expect(gone.map((row) => row.work_id).sort()).toEqual([removed, dead].sort());
    expect(gone.every((row) => row.merged_into === null)).toBe(true);
    expect(await store.computeDifferences()).toEqual({
      added: 1,
      changed: 0,
      unchanged: 0,
      merged: 0,
      retired: 2,
      retiredConfirmedDead: 1,
    });
  });

  it('[SRC-01] computing the differences writes nothing in the dataset tables', async () => {
    const kept = await work(['mal:50']);
    await store.loadEntries([line(1, ['mal:51'])]);
    const before = await admin`select xmin::text, * from app.works where id = ${kept}`;
    await store.computeDifferences();
    const after = await admin`select xmin::text, * from app.works where id = ${kept}`;
    expect(after).toEqual(before);
    const [entries] = await admin`select count(*)::int as count from app.anime_dataset_entries`;
    expect(entries).toEqual({ count: 1 });
  });
});

describe('dataset import run', () => {
  const fixtureSource = (text: string): DatasetSource => ({
    openEntries: () =>
      Promise.resolve({
        ok: true,
        value: { lines: () => ReadableStream.from(text.split('\n')), digestMatches: () => true },
      }),
    deadEntries: (provider) =>
      Promise.resolve({ ok: true, value: provider === 'kitsu' ? ['77'] : [] }),
  });

  it('[NFR-OPS-01] import run is recorded in job_runs', async () => {
    const text = await readFile(FIXTURE, 'utf8');
    const report = await importDataset({ source: fixtureSource(text), store });
    expect(report).toMatchObject({ status: 'succeeded' });
    const runs =
      await admin`select job, status, error, finished_at is not null as finished, counters
      from app.job_runs`;
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      job: 'dataset_import',
      status: 'succeeded',
      error: null,
      finished: true,
      counters: {
        release: '2026-48',
        lines: 3,
        urls: 7,
        unmatched_urls: 0,
        dead_entries: 1,
        added: 3,
        changed: 0,
        unchanged: 0,
        skipped: false,
      },
    });
    const [work] = await admin`select
      (select count(*)::int from app.anime_dataset_load_entries) as entries,
      (select count(*)::int from app.anime_dataset_load_dead) as dead`;
    expect(work).toEqual({ entries: 0, dead: 0 });
    expect(await store.lastImportedRelease()).toBe('2026-48');

    const again = await importDataset({ source: fixtureSource(text), store });
    expect(again.counters).toEqual({
      release: '2026-48',
      last_update: '2026-11-29',
      skipped: true,
    });
  });

  it('[NFR-OPS-01] a failed run is recorded with its error code', async () => {
    const report = await importDataset({
      source: {
        openEntries: () => Promise.resolve({ ok: false, error: 'DATASET_ASSET_MISSING' }),
        deadEntries: () => Promise.resolve({ ok: true, value: [] }),
      },
      store,
    });
    expect(report.status).toBe('failed');
    const runs = await admin`select status, error from app.job_runs`;
    expect(runs).toEqual([{ status: 'failed', error: 'DATASET_ASSET_MISSING' }]);
    expect(await store.lastImportedRelease()).toBeNull();
  });
});
