import { createDbClient } from '@torii/db';
import type { DbClient } from '@torii/db';
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { AdultList } from '../application/adult-list.js';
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

const ADULT: AdultList = {
  version: '1',
  tags: [{ tag: 'erotica', classification: 'erotica' }],
  overrides: [],
};

/** Synthetic labels: `erotica` sits in a group to prove the adult column is kept apart. */
const labels = (version = '1', patch: Partial<TagLabels> = {}): TagLabels => ({
  version,
  groups: [
    {
      key: 'sci-fi',
      category: 'genre',
      labelFr: 'Science-fiction',
      labelEn: 'Sci-fi',
      excludeOnly: false,
    },
    {
      key: 'romance',
      category: 'genre',
      labelFr: 'Romance',
      labelEn: 'Romance',
      excludeOnly: false,
    },
  ],
  tags: [
    { tag: 'sci-fi', group: 'sci-fi', hidden: false },
    { tag: 'science fiction', group: 'sci-fi', hidden: false },
    { tag: 'erotica', group: 'romance', hidden: false },
    { tag: 'present', group: null, hidden: true },
  ],
  ...patch,
});

/** A line with MAL id 9000xx and these tags (synthetic, never a real entry). */
const line = (lineNo: number, tags: string[]) =>
  parseEntryLine(
    JSON.stringify({
      title: `Synthetic ${lineNo}`,
      sources: [`https://myanimelist.net/anime/${900_000 + lineNo}`],
      tags,
    }),
    lineNo,
  ).entry;

const release = async (name: string, lines: ReturnType<typeof line>[], tagLabels: TagLabels) => {
  await store.clearWorkTables();
  await store.loadEntries(lines);
  const counts = await store.applyRelease(name, ADULT, tagLabels);
  await store.clearWorkTables();
  return counts;
};

const classifications = () => admin`
  select tag, category, label_fr, label_en, group_key, hidden, adult
  from app.tag_classifications order by tag`;

describe('tag labels of the dataset', () => {
  it('[CAT-06] tag labels are loaded with their group and keep the adult classification', async () => {
    await release('2026-50', [line(1, ['sci-fi', 'present'])], labels());
    expect(await classifications()).toEqual([
      {
        tag: 'erotica',
        category: 'genre',
        label_fr: 'Romance',
        label_en: 'Romance',
        group_key: 'romance',
        hidden: false,
        adult: 'erotica',
      },
      {
        tag: 'present',
        category: 'other',
        label_fr: null,
        label_en: null,
        group_key: null,
        hidden: true,
        adult: null,
      },
      {
        tag: 'sci-fi',
        category: 'genre',
        label_fr: 'Science-fiction',
        label_en: 'Sci-fi',
        group_key: 'sci-fi',
        hidden: false,
        adult: null,
      },
      {
        tag: 'science fiction',
        category: 'genre',
        label_fr: 'Science-fiction',
        label_en: 'Sci-fi',
        group_key: 'sci-fi',
        hidden: false,
        adult: null,
      },
    ]);
  });

  it('[CAT-06] a tag that left the list returns to other and unchanged rows are not rewritten', async () => {
    const lines = [line(1, ['sci-fi'])];
    await release('2026-50', lines, labels());
    const xmin = async () =>
      admin`select tag, xmin::text from app.tag_classifications order by tag`;
    const before = await xmin();
    await release('2026-51', lines, labels());
    expect(await xmin()).toEqual(before);

    const reloaded = await store.reloadLists(
      ADULT,
      labels('2', { tags: labels().tags.filter((tag) => tag.tag !== 'present') }),
      false,
    );
    expect(reloaded.classification).toBeNull();
    const [present] = await admin`select category, label_fr, group_key, hidden
      from app.tag_classifications where tag = 'present'`;
    expect(present).toEqual({ category: 'other', label_fr: null, group_key: null, hidden: false });
  });

  it('[CAT-06] import counts frequent tags without a label', async () => {
    // 200 active works: the threshold is 2 works (1 %). `rare` (1 work) is below it, `present`
    // is hidden, `sci-fi` is labelled: only `mecha` and `magic` are counted.
    const lines = Array.from({ length: 200 }, (_, index) =>
      line(
        index + 1,
        index === 0 ? ['rare', 'mecha', 'magic'] : ['sci-fi', 'present', 'mecha', 'magic'],
      ),
    );
    const counts = await release('2026-50', lines, labels());
    expect(counts.frequentTagsUnlabeled).toBe(2);
    const reloaded = await store.reloadLists(ADULT, labels(), false);
    expect(reloaded.frequentTagsUnlabeled).toBe(2);
  });
});
