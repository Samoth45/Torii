import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { createDbClient } from '@torii/db';
import type { DbClient } from '@torii/db';
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { AdultList } from '../application/adult-list.js';
import { parseEntryLine } from '../application/dataset-line.js';
import { importDataset } from '../application/import-dataset.js';
import type { AdultListSource, DatasetSource, TagLabelsSource } from '../application/ports.js';
import type { TagLabels } from '../application/tag-labels.js';
import { countDifferences, planDifferences } from './differences.js';
import { PostgresImportStore } from './postgres-import-store.js';

const FIXTURE = new URL('../../../test/fixtures/dataset/release-2026-48.jsonl', import.meta.url);

const ADULT_LIST: AdultList = {
  version: '1',
  tags: [
    { tag: 'hentai', classification: 'pornographic' },
    { tag: 'erotica', classification: 'erotica' },
  ],
  overrides: [],
};
/** No tag labelled: the dataset tests do not depend on the list (tag-labels tests do). */
const TAG_LABELS: TagLabels = { version: '1', groups: [], tags: [] };

const tagLabels: TagLabelsSource = {
  read: () => Promise.resolve({ ok: true, value: TAG_LABELS }),
};

const adultList: AdultListSource = {
  read: () => Promise.resolve({ ok: true, value: ADULT_LIST }),
};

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

/** A loaded line whose `sources` give these `source:value` pairs, with more dataset fields. */
const line = (lineNo: number, ids: readonly string[], fields: Record<string, unknown> = {}) => {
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
  return parseEntryLine(
    JSON.stringify({ title: `Line ${lineNo}`, sources: urls, ...fields }),
    lineNo,
  ).entry;
};

/** Loads these lines as a release and applies it, like an import run. */
const release = async (name: string, lines: ReturnType<typeof line>[]) => {
  await store.clearWorkTables();
  await store.loadEntries(lines);
  const counts = await store.applyRelease(name, ADULT_LIST, TAG_LABELS);
  await store.clearWorkTables();
  return counts;
};

/** Every row of the dataset tables with its `xmin`: a rewritten row gets a new one. */
const catalog = async () => ({
  works:
    await admin`select xmin::text, id::text, state, merged_into::text from app.works order by id`,
  entries: await admin`select xmin::text, * from app.anime_dataset_entries order by work_id`,
  scores: await admin<
    { xmin: string; work_id: string; score: string }[]
  >`select xmin::text, work_id, score from app.anime_dataset_scores order by work_id`,
  ids: await admin`select xmin::text, * from app.external_ids order by source, value`,
  titles:
    await admin`select xmin::text, * from app.anime_title_search order by work_id, title_norm`,
  tags: await admin`select xmin::text, * from app.tag_frequencies order by tag`,
  corpus: await admin`select xmin::text, * from app.tag_corpus`,
});

/** The `dataset` ids of a work, as `source:value`. */
const idsOf = async (workId: string) =>
  (
    await admin<{ id: string }[]>`select source || ':' || value as id from app.external_ids
      where work_id = ${workId} and origin = 'dataset' order by 1`
  ).map((row) => row.id);

const stateOf = async (workId: string) =>
  (
    await admin<{ state: string; merged_into: string | null }[]>`
      select state, merged_into::text from app.works where id = ${workId}`
  )[0];

/** The difference counts of the loaded release, computed then rolled back. */
const counts = async () => {
  let result: unknown;
  await client.db
    .transaction(async (tx) => {
      await planDifferences(tx);
      result = await countDifferences(tx);
      tx.rollback();
    })
    .catch(() => undefined);
  return result;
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
    expect(await counts()).toMatchObject({ added: 1, changed: 1, unchanged: 1 });
  });

  it('[SRC-01] dataset split is planned on the line with the same MAL id', async () => {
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
    expect(await counts()).toMatchObject({ merged: 1, retired: 0 });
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
    expect(await counts()).toEqual({
      added: 1,
      changed: 0,
      unchanged: 0,
      merged: 0,
      retired: 2,
      retiredConfirmedDead: 1,
      reactivated: 0,
    });
  });

  it('[SRC-01] computing the differences writes nothing in the dataset tables', async () => {
    const kept = await work(['mal:50']);
    await store.loadEntries([line(1, ['mal:51'])]);
    const before = await admin`select xmin::text, * from app.works where id = ${kept}`;
    await counts();
    const after = await admin`select xmin::text, * from app.works where id = ${kept}`;
    expect(after).toEqual(before);
    const [entries] = await admin`select count(*)::int as count from app.anime_dataset_entries`;
    expect(entries).toEqual({ count: 1 });
  });
});

describe('applying the release to the catalog', () => {
  const score = (value: number) => ({
    score: { arithmeticGeometricMean: value, arithmeticMean: value, median: value },
  });

  it('[SRC-01] new lines become works with their entry, score and dataset ids', async () => {
    const counts = await release('2026-47', [
      line(1, ['mal:60', 'anidb:60'], {
        type: 'TV',
        episodes: 12,
        status: 'FINISHED',
        animeSeason: { season: 'SPRING', year: 2001 },
        picture: 'https://cdn.myanimelist.net/p.jpg',
        thumbnail: 'https://cdn.myanimelist.net/t.jpg',
        duration: { value: 1440, unit: 'SECONDS' },
        synonyms: ['Ligne Un', 'LINE 1'],
        tags: ['action', 'space'],
        studios: ['sunrise'],
        producers: ['bandai'],
        relatedAnime: ['https://myanimelist.net/anime/61'],
        ...score(8.756),
      }),
    ]);
    expect(counts).toMatchObject({ added: 1, scoresUpdated: 1 });
    const [entry] = await admin`select e.*, w.state, w.origin, w.media_type
      from app.anime_dataset_entries e join app.works w on w.id = e.work_id`;
    expect(entry).toMatchObject({
      default_title: 'Line 1',
      type: 'TV',
      episodes: 12,
      status: 'FINISHED',
      season: 'SPRING',
      year: 2001,
      picture_url: 'https://cdn.myanimelist.net/p.jpg',
      thumbnail_url: 'https://cdn.myanimelist.net/t.jpg',
      duration_seconds: 1440,
      sources: ['https://myanimelist.net/anime/60', 'https://anidb.net/anime/60'],
      synonyms: ['Ligne Un', 'LINE 1'],
      tags: ['action', 'space'],
      studios: ['sunrise'],
      producers: ['bandai'],
      related_urls: ['https://myanimelist.net/anime/61'],
      release: '2026-47',
      state: 'active',
      origin: 'anime_dataset',
      media_type: 'anime',
    });
    const workId = String(entry?.['work_id']);
    expect(await idsOf(workId)).toEqual(['anidb:60', 'mal:60']);
    expect(await admin`select score::text from app.anime_dataset_scores`).toEqual([
      { score: '8.76' },
    ]);
  });

  it('[SRC-01] unchanged entry is not rewritten', async () => {
    const lines = [
      line(1, ['mal:70'], { synonyms: ['Seventy'], tags: ['action'], ...score(7.5) }),
      line(2, ['mal:71'], { tags: ['action', 'drama'] }),
    ];
    await release('2026-47', lines);
    const before = await catalog();
    const counts = await release('2026-48', lines);
    expect(counts).toMatchObject({ added: 0, changed: 0, unchanged: 2, scoresUpdated: 0 });
    expect(await catalog()).toEqual(before);
  });

  it('[SRC-01] score-only change updates the score without rewriting the entry', async () => {
    await release('2026-47', [line(1, ['mal:80'], score(7.5)), line(2, ['mal:81'], score(6))]);
    const before = await catalog();
    const counts = await release('2026-48', [
      line(1, ['mal:80'], score(7.504)),
      line(2, ['mal:81'], score(6.25)),
    ]);
    expect(counts).toMatchObject({ unchanged: 2, scoresUpdated: 1 });
    const after = await catalog();
    expect(after.entries).toEqual(before.entries);
    expect(after.works).toEqual(before.works);
    expect(after.scores.map((row) => row['score'])).toEqual(
      before.scores.map((row) => (row['score'] === '6.00' ? '6.25' : row['score'])),
    );

    const removed = await release('2026-49', [
      line(1, ['mal:80']),
      line(2, ['mal:81'], score(6.25)),
    ]);
    expect(removed).toMatchObject({ unchanged: 2, scoresUpdated: 1 });
    expect(await admin`select score::text from app.anime_dataset_scores`).toEqual([
      { score: '6.25' },
    ]);
  });

  it('[SRC-01] changed entry is replaced with its dataset ids and title search', async () => {
    await release('2026-47', [line(1, ['mal:90', 'anidb:90'], { synonyms: ['Old name'] })]);
    const [{ work_id: workId } = { work_id: '' }] = await admin<
      { work_id: string }[]
    >`select work_id::text from app.anime_dataset_entries`;
    const counts = await release('2026-48', [
      line(1, ['mal:90', 'kitsu:90'], { title: 'New title', synonyms: ['NEW TITLE', 'Autre'] }),
    ]);
    expect(counts).toMatchObject({ changed: 1, added: 0 });
    expect(await idsOf(workId)).toEqual(['kitsu:90', 'mal:90']);
    expect(
      await admin`select title, is_default from app.anime_title_search order by is_default desc, title`,
    ).toEqual([
      { title: 'New title', is_default: true },
      { title: 'Autre', is_default: false },
    ]);
    const [entry] = await admin`select default_title, release from app.anime_dataset_entries`;
    expect(entry).toEqual({ default_title: 'New title', release: '2026-48' });
  });

  it('[SRC-01] removed dataset entry is marked retired and kept for lists', async () => {
    await release('2026-47', [line(1, ['mal:100'], { tags: ['action'] }), line(2, ['mal:101'])]);
    const [{ work_id: removed } = { work_id: '' }] = await admin<{ work_id: string }[]>`
      select e.work_id::text from app.external_ids e where e.value = '100'`;
    const counts = await release('2026-48', [line(2, ['mal:101'])]);
    expect(counts).toMatchObject({ retired: 1, unchanged: 1 });
    expect(await stateOf(removed)).toEqual({ state: 'retired', merged_into: null });
    // The work, its entry and its ids stay: lists keep pointing to it.
    expect(await idsOf(removed)).toEqual(['mal:100']);
    const [entry] = await admin`select count(*)::int as count from app.anime_dataset_entries
      where work_id = ${removed}`;
    expect(entry).toEqual({ count: 1 });
    expect(await admin`select tag, work_count from app.tag_frequencies`).toEqual([]);
    expect(await admin`select source, work_count from app.tag_corpus`).toEqual([
      { source: 'anime_dataset', work_count: 1 },
    ]);
  });

  it('[SRC-01] retired work found again in the release is reactivated', async () => {
    await release('2026-47', [line(1, ['mal:110'])]);
    const [{ work_id: workId } = { work_id: '' }] = await admin<
      { work_id: string }[]
    >`select work_id::text from app.anime_dataset_entries`;
    await release('2026-48', [line(2, ['mal:111'])]);
    expect(await stateOf(workId)).toMatchObject({ state: 'retired' });
    const counts = await release('2026-49', [line(1, ['mal:110']), line(2, ['mal:111'])]);
    expect(counts).toMatchObject({ reactivated: 1, changed: 1, unchanged: 1, added: 0 });
    expect(await stateOf(workId)).toEqual({ state: 'active', merged_into: null });
    const [entry] = await admin`select release from app.anime_dataset_entries
      where work_id = ${workId}`;
    expect(entry).toEqual({ release: '2026-49' });
  });

  it('[SRC-01] dataset merge keeps list entries on the surviving work', async () => {
    const oldest = await work(['mal:120']);
    const newer = await work(['mal:121', 'anidb:121']);
    const counts = await release('2026-48', [line(1, ['mal:120', 'mal:121'])]);
    expect(counts).toMatchObject({ merged: 1, changed: 1 });
    // The merged work stays, pointing to the survivor: lists follow `merged_into`.
    expect(await stateOf(newer)).toEqual({ state: 'merged', merged_into: oldest });
    expect(await stateOf(oldest)).toEqual({ state: 'active', merged_into: null });
  });

  it('[SRC-01] merged work hands its dataset ids to the surviving work', async () => {
    const oldest = await work(['mal:130']);
    const newer = await work(['mal:131', 'anidb:131']);
    await release('2026-48', [line(1, ['mal:130', 'mal:131', 'anidb:131'])]);
    expect(await idsOf(oldest)).toEqual(['anidb:131', 'mal:130', 'mal:131']);
    expect(await idsOf(newer)).toEqual([]);
  });

  it('[SRC-01] dataset split keeps the work on the line with the same MAL id', async () => {
    const split = await work(['mal:140', 'anidb:140', 'kitsu:140']);
    const counts = await release('2026-48', [
      line(1, ['anidb:140', 'kitsu:140', 'mal:141']),
      line(2, ['mal:140']),
    ]);
    expect(counts).toMatchObject({ added: 1, changed: 1 });
    expect(await idsOf(split)).toEqual(['mal:140']);
    const [{ work_id: other } = { work_id: '' }] = await admin<{ work_id: string }[]>`
      select work_id::text from app.external_ids where source = 'mal' and value = '141'`;
    expect(await idsOf(other)).toEqual(['anidb:140', 'kitsu:140', 'mal:141']);
  });

  it('[SRC-01] tag frequencies and corpus count the active works', async () => {
    await release('2026-47', [
      line(1, ['mal:150'], { tags: ['action', 'space', 'action'] }),
      line(2, ['mal:151'], { tags: ['action'] }),
    ]);
    expect(
      await admin`select source, tag, work_count from app.tag_frequencies order by tag`,
    ).toEqual([
      { source: 'anime_dataset', tag: 'action', work_count: 2 },
      { source: 'anime_dataset', tag: 'space', work_count: 1 },
    ]);
    await release('2026-48', [line(2, ['mal:151'], { tags: ['drama'] })]);
    expect(await admin`select tag, work_count from app.tag_frequencies order by tag`).toEqual([
      { tag: 'drama', work_count: 1 },
    ]);
    expect(await admin`select work_count from app.tag_corpus`).toEqual([{ work_count: 1 }]);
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
    const report = await importDataset({
      source: fixtureSource(text),
      store,
      adultList,
      tagLabels,
    });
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
        reactivated: 0,
        scores_updated: 3,
        skipped: false,
        adult_list_version: '1',
        reclassified: 0,
        unmatched_overrides: 0,
        tag_labels_version: '1',
        // `action`, the only tag of the 3 works, has no label in the empty list.
        frequent_tags_unlabeled: 1,
      },
    });
    expect(runs[0]?.['counters']).toHaveProperty('db_size_bytes', expect.any(Number));
    const [works] = await admin`select count(*)::int as count from app.works
      where origin = 'anime_dataset' and state = 'active'`;
    expect(works).toEqual({ count: 3 });
    const [work] = await admin`select
      (select count(*)::int from app.anime_dataset_load_entries) as entries,
      (select count(*)::int from app.anime_dataset_load_dead) as dead`;
    expect(work).toEqual({ entries: 0, dead: 0 });
    expect(await store.lastImport()).toEqual({
      release: '2026-48',
      adultListVersion: '1',
      tagLabelsVersion: '1',
    });

    const again = await importDataset({ source: fixtureSource(text), store, adultList, tagLabels });
    expect(again.counters).toEqual({
      adult_list_version: '1',
      tag_labels_version: '1',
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
      adultList,
      tagLabels,
    });
    expect(report.status).toBe('failed');
    const runs = await admin`select status, error from app.job_runs`;
    expect(runs).toEqual([{ status: 'failed', error: 'DATASET_ASSET_MISSING' }]);
    expect(await store.lastImport()).toBeNull();
  });

  it('[SRC-01] failed import leaves the previous catalog intact', async () => {
    const text = await readFile(FIXTURE, 'utf8');
    await importDataset({ source: fixtureSource(text), store, adultList, tagLabels });
    const before = await catalog();
    const [, first = '', second = ''] = text.trimEnd().split('\n');
    // The next release changes a line, drops another and adds one the catalog cannot take: the
    // apply step fails after it began writing.
    const next = [
      text.split('\n')[0]?.replaceAll('2026-48', '2026-49') ?? '',
      first.replace('Synthetic One', 'Synthetic One, renamed'),
      second,
      JSON.stringify({
        sources: ['https://myanimelist.net/anime/900004'],
        title: 'Synthetic Four',
        animeSeason: { season: 'SPRING', year: 'not a year' },
      }),
    ].join('\n');
    const report = await importDataset({
      source: fixtureSource(next),
      store,
      adultList,
      tagLabels,
    });
    expect(report).toMatchObject({ status: 'failed', error: 'DATASET_IMPORT_FAILED' });
    // It failed in the apply transaction, after the new works were written.
    expect((report.cause as Error).message).toMatch(/insert into app.anime_dataset_entries/);
    expect(await catalog()).toEqual(before);
    expect(await store.lastImport()).toEqual({
      release: '2026-48',
      adultListVersion: '1',
      tagLabelsVersion: '1',
    });
    const [loaded] = await admin`select count(*)::int as count from app.anime_dataset_load_entries`;
    expect(loaded).toEqual({ count: 0 });
  });
});
