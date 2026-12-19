// GET /api/tags (dataset) and tag groups in GET /api/catalog/search and GET /api/anime/:id against
// real Postgres and Redis (T-313, specs 2.4 and 4.3). Tags and labels are synthetic.
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import type { AnimeDetails, CatalogSearchResponse, TagListResponse } from '@torii/shared';
import postgres from 'postgres';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { startTestApi } from './support/app.js';
import type { TestApi } from './support/app.js';
import { seedAnime } from './support/catalog.js';
import { startTestRedis } from './support/redis.js';
import type { TestRedis } from './support/redis.js';

let database: TestDatabase;
let redis: TestRedis;
let owner: Sql;
let api: TestApi;

const ids: Record<string, string> = {};

/** `tag_classifications` rows as the import writes them from `tag-labels.json` and `adult-tags.json`. */
const classify = async (
  tag: string,
  row: {
    group?: string;
    category?: string;
    fr?: string;
    en?: string;
    hidden?: boolean;
    adult?: 'erotica' | 'pornographic';
  },
) => {
  await owner`
    insert into app.tag_classifications
      (source, tag, category, label_fr, label_en, group_key, hidden, adult)
    values ('anime_dataset', ${tag}, ${row.category ?? 'other'}, ${row.fr ?? null}, ${row.en ?? null},
      ${row.group ?? null}, ${row.hidden ?? false}, ${row.adult ?? null})`;
};

beforeAll(async () => {
  [database, redis] = await Promise.all([startTestDatabase(), startTestRedis()]);
  owner = postgres(database.url, { max: 1, onnotice: () => {} });
  api = await startTestApi(database, redis);

  ids['spaceA'] = await seedAnime(owner, {
    title: 'Synthetic Space A',
    tags: ['sci-fi', 'present', 'comedy'],
  });
  ids['spaceB'] = await seedAnime(owner, {
    title: 'Synthetic Space B',
    tags: ['science fiction', 'mecha'],
  });
  ids['spaceC'] = await seedAnime(owner, {
    title: 'Synthetic Space C',
    tags: ['sci fi', 'comedy'],
  });
  ids['plain'] = await seedAnime(owner, { title: 'Synthetic Plain', tags: ['comedy', 'mecha'] });
  ids['adult'] = await seedAnime(owner, {
    title: 'Synthetic Adult',
    tags: ['comedy', 'erotica'],
    contentRating: 'erotica',
  });

  const sciFi = { group: 'sci-fi', category: 'genre', fr: 'Science-fiction', en: 'Sci-fi' };
  await classify('sci-fi', sciFi);
  await classify('science fiction', sciFi);
  await classify('sci fi', sciFi);
  await classify('comedy', { group: 'comedy', category: 'genre', fr: 'Comédie', en: 'Comedy' });
  await classify('present', { hidden: true });
  await classify('erotica', {
    group: 'erotica',
    category: 'theme',
    fr: 'Érotique',
    en: 'Erotica',
    adult: 'erotica',
  });
  await classify('hentai', { adult: 'pornographic' });
  // What the import computes from the active works (6.5).
  await owner`
    insert into app.tag_frequencies (source, tag, work_count)
    select 'anime_dataset', t.tag, count(*)::int
    from app.anime_dataset_entries e cross join lateral unnest(e.tags) t(tag)
    group by t.tag`;
  await owner`analyze`;
});

afterAll(async () => {
  await api?.close();
  await owner?.end();
  await Promise.all([database?.stop(), redis?.stop()]);
});

const tagList = async (query: string): Promise<TagListResponse> => {
  const response = await api.get(`/tags?${query}`);
  expect(response.status).toBe(200);
  return response.body as TagListResponse;
};

const titles = async (query: string): Promise<string[]> => {
  const response = await api.get(`/catalog/search?type=anime&sort=title&${query}`);
  expect(response.status).toBe(200);
  return ((response.body as CatalogSearchResponse).anime?.results ?? []).map((w) => w.defaultTitle);
};

describe('GET /api/tags', () => {
  it('[CAT-06] tags have French and English labels', async () => {
    const list = await tagList('source=anime_dataset');
    expect(list).toEqual({
      source: 'anime_dataset',
      groups: [
        // Genres first, then by the work count of the most frequent tag of the group.
        {
          key: 'comedy',
          category: 'genre',
          labelFr: 'Comédie',
          labelEn: 'Comedy',
          tags: ['comedy'],
          excludeOnly: false,
        },
        {
          key: 'sci-fi',
          category: 'genre',
          labelFr: 'Science-fiction',
          labelEn: 'Sci-fi',
          tags: ['sci fi', 'sci-fi', 'science fiction'],
          excludeOnly: false,
        },
        // A tag outside the list: its raw name, no label.
        {
          key: 'mecha',
          category: 'other',
          labelFr: null,
          labelEn: null,
          tags: ['mecha'],
          excludeOnly: false,
        },
      ],
    });
  });

  it('[DISC-07] adult tags are listed only with erotica', async () => {
    const keys = async (query: string) =>
      (await tagList(`source=anime_dataset${query}`)).groups.map((group) => group.key);
    expect(await keys('')).not.toContain('erotica');
    expect(await keys('&erotica=1')).toContain('erotica');
    // A pornographic tag never shows.
    expect(await keys('&erotica=1')).not.toContain('hentai');
  });

  it('[CAT-06] hidden tag appears neither in the tag list nor in anime details', async () => {
    const list = await tagList('source=anime_dataset&erotica=1');
    expect(list.groups.flatMap((group) => group.tags)).not.toContain('present');
    const response = await api.get(`/anime/${ids['spaceA']}`);
    expect(response.status).toBe(200);
    expect((response.body as AnimeDetails).tags).toEqual(['sci-fi', 'comedy']);
  });

  it('[CAT-06] an unknown source is refused', async () => {
    expect((await api.get('/tags')).status).toBe(400);
    expect((await api.get('/tags?source=anilist')).status).toBe(400);
  });
});

describe('tag groups in GET /api/catalog/search', () => {
  it('[DISC-02] tags of one group match with OR', async () => {
    expect(await titles('genres=sci-fi')).toEqual([
      'Synthetic Space A',
      'Synthetic Space B',
      'Synthetic Space C',
    ]);
  });

  it('[DISC-02] tag groups combine with AND', async () => {
    expect(await titles('genres=sci-fi&genres=comedy')).toEqual([
      'Synthetic Space A',
      'Synthetic Space C',
    ]);
  });

  it('[DISC-02] excluding a group excludes any of its tags', async () => {
    expect(await titles('exclude=sci-fi')).toEqual(['Synthetic Plain']);
  });

  it('[DISC-02] a raw tag alone stays a valid filter', async () => {
    // A tag outside the list, and a raw tag of a group asked alone: it matches itself only.
    expect(await titles('genres=mecha')).toEqual(['Synthetic Plain', 'Synthetic Space B']);
    expect(await titles('genres=science fiction')).toEqual(['Synthetic Space B']);
  });
});
