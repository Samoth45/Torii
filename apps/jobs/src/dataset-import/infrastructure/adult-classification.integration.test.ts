import { createDbClient } from '@torii/db';
import type { DbClient } from '@torii/db';
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { AdultList, AdultOverride } from '../application/adult-list.js';
import { parseEntryLine } from '../application/dataset-line.js';
import type { TagLabels } from '../application/tag-labels.js';
import { PostgresImportStore } from './postgres-import-store.js';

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
    app.anime_dataset_load_dead, app.tag_classifications, app.adult_overrides,
    app.tag_frequencies, app.tag_corpus cascade`;
});

const override = (
  value: string,
  classification: AdultOverride['classification'],
  rule = 'M',
): AdultOverride => ({ source: 'mal', value, classification, rule, note: `Override ${value}.` });

/** No tag labelled: the classification does not depend on the tag labels (T-313). */
const NO_LABELS: TagLabels = { version: '1', groups: [], tags: [] };

/** The adult list and the tag labels loaded alone, every work classified again (D-39). */
const reclassify = async (adult: AdultList) =>
  (await store.reloadLists(adult, NO_LABELS, true)).classification;

/** The list of V-02, version 1, with these per-work overrides. */
const list = (overrides: AdultOverride[] = [], version = '1'): AdultList => ({
  version,
  tags: [
    { tag: 'hentai', classification: 'pornographic' },
    { tag: 'erotica', classification: 'erotica' },
  ],
  overrides,
});

/** A line with MAL id 9000xx and these tags (synthetic, never a real entry). */
const line = (lineNo: number, tags: string[], malIds: number[] = [900_000 + lineNo]) =>
  parseEntryLine(
    JSON.stringify({
      title: `Synthetic ${lineNo}`,
      sources: malIds.map((id) => `https://myanimelist.net/anime/${id}`),
      tags,
    }),
    lineNo,
  ).entry;

/** Loads these lines as a release and applies it with the list, like an import run. */
const release = async (name: string, lines: ReturnType<typeof line>[], adult: AdultList) => {
  await store.clearWorkTables();
  await store.loadEntries(lines);
  const counts = await store.applyRelease(name, adult, NO_LABELS);
  await store.clearWorkTables();
  return counts;
};

interface Rating {
  state: string;
  content_rating: string;
  content_rating_source: string | null;
}

/** State and content rating of the work of a MAL id, with the `xmin` of its row. */
const ratingOf = async (malId: number) => {
  const [row] = await admin<(Rating & { xmin: string })[]>`
    select w.state, w.content_rating, w.content_rating_source, w.xmin::text
    from app.works w join app.external_ids x on x.work_id = w.id
    where x.media_type = 'anime' and x.source = 'mal' and x.value = ${String(malId)}`;
  return row;
};

const rating = async (malId: number): Promise<Rating | undefined> => {
  const row = await ratingOf(malId);
  if (row === undefined) return undefined;
  const { xmin: _xmin, ...value } = row;
  return value;
};

const EXCLUDED = { state: 'excluded', content_rating: 'safe', content_rating_source: 'tag' };
const EROTICA = { state: 'active', content_rating: 'erotica', content_rating_source: 'tag' };
const SAFE = { state: 'active', content_rating: 'safe', content_rating_source: null };

const manualCorrection = async (malId: number, classification: string | null) => {
  const workId = (
    await admin<{ id: string }[]>`select work_id::text as id from app.external_ids
      where media_type = 'anime' and source = 'mal' and value = ${String(malId)}`
  )[0]?.id;
  await admin`insert into app.catalog_corrections (work_id, field, value, reason)
    values (${workId ?? ''}, 'adult', ${admin.json({ classification })}, 'Test.')`;
};

describe('adult classification of the dataset', () => {
  it('[SRC-05] pornographic dataset entry is excluded', async () => {
    const counts = await release(
      '2026-47',
      [line(1, ['hentai', 'erotica']), line(2, ['erotica', 'romance']), line(3, ['romance'])],
      list(),
    );
    expect(await rating(900_001)).toEqual(EXCLUDED);
    expect(await rating(900_002)).toEqual(EROTICA);
    expect(await rating(900_003)).toEqual(SAFE);
    expect(counts).toMatchObject({ reclassified: 2, unmatchedOverrides: 0 });
    // The list is loaded in our tag classification (2.4).
    expect(
      await admin`select tag, adult from app.tag_classifications
        where source = 'anime_dataset' order by tag`,
    ).toEqual([
      { tag: 'erotica', adult: 'erotica' },
      { tag: 'hentai', adult: 'pornographic' },
    ]);
    // An excluded work does not count in the tag frequencies of the recommendations.
    expect(await admin`select tag, work_count from app.tag_frequencies order by tag`).toEqual([
      { tag: 'erotica', work_count: 1 },
      { tag: 'romance', work_count: 2 },
    ]);
    expect(await admin`select work_count from app.tag_corpus`).toEqual([{ work_count: 2 }]);
  });

  it('[SRC-05] list override wins over tag rule', async () => {
    const counts = await release(
      '2026-47',
      [
        line(1, ['hentai']),
        line(2, ['erotica']),
        line(3, ['hentai']),
        // One entry with two MAL ids, each with an override: the strictest wins (SRC-05 CA1).
        line(4, ['romance'], [900_004, 900_014]),
      ],
      list([
        override('900001', null, 'M'),
        override('900002', null, 'R4'),
        override('900003', 'erotica', 'R3'),
        override('900004', null),
        override('900014', 'erotica'),
        override('900099', 'pornographic'),
      ]),
    );
    expect(await rating(900_001)).toEqual({ ...SAFE, content_rating_source: 'mal' });
    expect(await rating(900_002)).toEqual({ ...SAFE, content_rating_source: 'mal' });
    expect(await rating(900_003)).toEqual({ ...EROTICA, content_rating_source: 'mal' });
    expect(await rating(900_004)).toEqual({ ...EROTICA, content_rating_source: 'mal' });
    // An override that reaches no work is counted (job_runs `unmatched_overrides`).
    expect(counts.unmatchedOverrides).toBe(1);
    expect(
      await admin`select source, value, classification, rule from app.adult_overrides
        order by value`,
    ).toHaveLength(6);
  });

  it('[SRC-05] manual correction wins over tag rule', async () => {
    const lines = [line(1, ['hentai']), line(2, ['romance']), line(3, ['erotica'])];
    const withOverride = list([override('900001', 'pornographic')]);
    await release('2026-47', lines, withOverride);
    await manualCorrection(900_001, null);
    await manualCorrection(900_002, 'pornographic');
    await manualCorrection(900_003, 'erotica');
    await manualCorrection(900_003, null);

    await release('2026-48', lines, withOverride);
    // Over the tags and the override of the list; the latest correction of a work wins.
    expect(await rating(900_001)).toEqual({ ...SAFE, content_rating_source: 'manual' });
    expect(await rating(900_002)).toEqual({ ...EXCLUDED, content_rating_source: 'manual' });
    expect(await rating(900_003)).toEqual({ ...SAFE, content_rating_source: 'manual' });

    // The next import does not overwrite it.
    const before = await ratingOf(900_001);
    const counts = await release('2026-49', lines, withOverride);
    expect(counts.reclassified).toBe(0);
    expect(await ratingOf(900_001)).toEqual(before);
  });

  it('[SRC-05] new list version reclassifies unchanged entries', async () => {
    const lines = [line(1, ['borderline porn']), line(2, ['hentai'])];
    await release('2026-47', lines, list());
    expect(await rating(900_001)).toEqual(SAFE);

    // Same release, new list: no line is loaded, every work is classified again (D-39).
    const v2: AdultList = {
      ...list([override('900002', 'erotica', 'R3')], '2'),
      tags: [...list().tags, { tag: 'borderline porn', classification: 'erotica' }],
    };
    expect(await reclassify(v2)).toEqual({ reclassified: 2, unmatchedOverrides: 0 });
    expect(await rating(900_001)).toEqual(EROTICA);
    expect(await rating(900_002)).toEqual({ ...EROTICA, content_rating_source: 'mal' });
    expect(await admin`select tag, work_count from app.tag_frequencies order by tag`).toEqual([
      { tag: 'borderline porn', work_count: 1 },
      { tag: 'hentai', work_count: 1 },
    ]);

    // A new release whose entries are unchanged, back to list version 1.
    const counts = await release('2026-48', lines, list());
    expect(counts).toMatchObject({ unchanged: 2, reclassified: 2 });
    expect(await rating(900_001)).toEqual(SAFE);
    expect(await rating(900_002)).toEqual(EXCLUDED);
    expect(
      await admin`select tag from app.tag_classifications where adult is not null order by tag`,
    ).toEqual([{ tag: 'erotica' }, { tag: 'hentai' }]);
    expect(await admin`select count(*)::int as count from app.adult_overrides`).toEqual([
      { count: 0 },
    ]);
  });

  it('[SRC-05] entry no longer classified returns to active', async () => {
    await release('2026-47', [line(1, ['hentai']), line(2, ['erotica'])], list());
    expect(await rating(900_001)).toEqual(EXCLUDED);

    // The dataset drops the tags (changed entries).
    const counts = await release('2026-48', [line(1, ['action']), line(2, ['action'])], list());
    expect(counts).toMatchObject({ changed: 2, reclassified: 2 });
    expect(await rating(900_001)).toEqual(SAFE);
    expect(await rating(900_002)).toEqual(SAFE);

    // An override removed from the list gives the decision back to the tags.
    await release('2026-49', [line(1, ['hentai'])], list([override('900001', null)]));
    expect(await rating(900_001)).toEqual({ ...SAFE, content_rating_source: 'mal' });
    await release('2026-50', [line(1, ['hentai'])], list());
    expect(await rating(900_001)).toEqual(EXCLUDED);
  });

  it('[SRC-05] unchanged classification is not rewritten', async () => {
    const lines = [line(1, ['hentai']), line(2, ['erotica']), line(3, ['romance'])];
    const adult = list([override('900003', null)]);
    await release('2026-47', lines, adult);
    const rows = async () => ({
      works: await admin`select xmin::text, id from app.works order by id`,
      tags: await admin`select xmin::text, tag from app.tag_classifications order by tag`,
      overrides: await admin`select xmin::text, value from app.adult_overrides order by value`,
    });
    const before = await rows();

    expect((await release('2026-48', lines, adult)).reclassified).toBe(0);
    expect(await reclassify(adult)).toEqual({ reclassified: 0, unmatchedOverrides: 0 });
    expect(await rows()).toEqual(before);
  });

  it('[D-39] retired and merged works are not classified', async () => {
    await release('2026-47', [line(1, ['romance']), line(2, ['romance'])], list());
    await admin`update app.works set state = 'retired'
      where id = (select work_id from app.external_ids where source = 'mal' and value = '900002')`;
    await release('2026-48', [line(1, ['romance'])], list());
    await admin`update app.anime_dataset_entries set tags = '{hentai}'`;
    expect((await reclassify(list([], '2')))?.reclassified).toBe(1);
    expect(await rating(900_001)).toEqual(EXCLUDED);
    expect(await rating(900_002)).toEqual({ ...SAFE, state: 'retired' });
  });
});
