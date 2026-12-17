// Manga routes against real Postgres and Redis, MangaDex from recorded fixtures (T-306, specs 4.3):
// GET /api/manga/:mangadexId, its snapshot refresh, GET /api/manga/authors/:id, and the manga
// block of GET /api/catalog/search when MangaDex is unavailable.
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import { catalogSearchResponseSchema, mangaDetailsSchema, mangaWorkId } from '@torii/shared';
import { Redis } from '@upstash/redis';
import postgres from 'postgres';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { startTestApi } from './support/app.js';
import type { TestApi } from './support/app.js';
import { seedAnime } from './support/catalog.js';
import { startTestRedis } from './support/redis.js';
import type { TestRedis } from './support/redis.js';

/** Recorded in `test/fixtures/mangadex/manga-detail.json`. */
const SOLO_LEVELING = '32d76d19-8a05-4db0-9fc2-e0b0648fe9d0';
/** Recorded with `contentRating: pornographic`. */
const PORNOGRAPHIC = 'c2c8e42b-b242-4c69-ad99-6b3ce4ad55de';

let database: TestDatabase;
let redis: TestRedis;
let owner: Sql;
let api: TestApi;

beforeAll(async () => {
  [database, redis] = await Promise.all([startTestDatabase(), startTestRedis()]);
  owner = postgres(database.url, { max: 1, onnotice: () => {} });
  api = await startTestApi(database, redis);
});

afterAll(async () => {
  await api?.close();
  await owner?.end();
  await Promise.all([database?.stop(), redis?.stop()]);
});

const snapshotRows = () => owner<Record<string, unknown>[]>`
  select work_id, mangadex_id::text, default_title, titles, cover_file, tags, chapter_count,
    status, demographic, year, mangadex_rating, refreshed_at
  from app.manga_snapshots`;

describe('GET /api/manga/:mangadexId', () => {
  it('[SRC-03] reading a manga in no list creates no snapshot', async () => {
    expect((await api.get(`/manga/${SOLO_LEVELING}`)).status).toBe(200);
    expect(await snapshotRows()).toEqual([]);
    expect(await owner`select id from app.works where media_type = 'manga'`).toEqual([]);
  });

  it('[CAT-02] manga details show authors linking to their works', async () => {
    const response = await api.get(`/manga/${SOLO_LEVELING}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe(
      'public, s-maxage=300, stale-while-revalidate=3600',
    );
    const details = mangaDetailsSchema.parse(response.body);
    expect(details).toMatchObject({
      id: mangaWorkId(SOLO_LEVELING),
      mangadexId: SOLO_LEVELING,
      defaultTitle: 'Na Honjaman Level-Up',
      titles: { en: 'Solo Leveling' },
      status: 'completed',
      total: 200,
      state: 'active',
      attribution: 'mangadex',
    });
    expect(details.authors.map((author) => author.name)).toContain('Chugong (추공)');
    expect(details.artists).toHaveLength(2);
    expect(details.imageUrl).toMatch(/^\/img\/md\/[\w-]{22}\/32d76d19-/);
    // `manga-detail.json` has a `raw` link and database keys (`al`, `mal`…): the raw link only.
    expect(details.officialLinks).toEqual([
      { key: 'raw', url: 'https://page.kakao.com/content/50866481', domain: 'page.kakao.com' },
    ]);
  });

  it('[CAT-02] invalid, unknown and pornographic ids answer an error code', async () => {
    expect(await api.get('/manga/not-a-uuid')).toMatchObject({
      status: 400,
      body: { error: { code: 'VALIDATION_FAILED' } },
    });
    expect(await api.get('/manga/0190a8b2-7c3e-7f00-8000-000000000001')).toMatchObject({
      status: 404,
      body: { error: { code: 'WORK_NOT_FOUND' } },
    });
    expect(await api.get(`/manga/${PORNOGRAPHIC}?erotica=1`)).toMatchObject({
      status: 404,
      body: { error: { code: 'WORK_NOT_FOUND' } },
    });
  });

  it('[SRC-03] the details page refreshes the snapshot of a referenced manga', async () => {
    const workId = mangaWorkId(SOLO_LEVELING);
    await owner`
      insert into app.works (id, media_type, origin, content_rating, content_rating_source)
      values (${workId}, 'manga', 'mangadex', 'safe', 'mangadex')`;
    await owner`
      insert into app.manga_snapshots (work_id, mangadex_id, default_title, refreshed_at)
      values (${workId}, ${SOLO_LEVELING}, 'Old title', now() - interval '10 days')`;

    expect((await api.get(`/manga/${SOLO_LEVELING}`)).status).toBe(200);

    const [snapshot] = await snapshotRows();
    expect(snapshot).toMatchObject({
      work_id: workId,
      mangadex_id: SOLO_LEVELING,
      default_title: 'Na Honjaman Level-Up',
      titles: { en: 'Solo Leveling' },
      // A file name, never a URL (D-45).
      cover_file: 'e90bdc47-c8b9-4df7-b2c0-17641b645ee1.jpg',
      chapter_count: 200,
      status: 'completed',
      year: 2018,
      // No statistics fixture for this work: no rating yet.
      mangadex_rating: null,
    });
    expect((snapshot?.tags as string[]).length).toBeGreaterThan(0);
    expect(Date.now() - (snapshot?.refreshed_at as Date).getTime()).toBeLessThan(60_000);
  });

  it('[CAT-02] an excluded manga answers WORK_NOT_FOUND', async () => {
    await owner`update app.works set state = 'excluded' where id = ${mangaWorkId(SOLO_LEVELING)}`;
    expect(await api.get(`/manga/${SOLO_LEVELING}`)).toMatchObject({
      status: 404,
      body: { error: { code: 'WORK_NOT_FOUND' } },
    });
    await owner`update app.works set state = 'active' where id = ${mangaWorkId(SOLO_LEVELING)}`;
  });
});

describe('GET /api/manga/authors/:mangadexAuthorId', () => {
  it('[CAT-05] an unknown author answers AUTHOR_NOT_FOUND', async () => {
    expect(await api.get('/manga/authors/0190a8b2-7c3e-7f00-8000-000000000001')).toMatchObject({
      status: 404,
      body: { error: { code: 'AUTHOR_NOT_FOUND' } },
    });
    expect(await api.get('/manga/authors/nobody')).toMatchObject({
      status: 400,
      body: { error: { code: 'VALIDATION_FAILED' } },
    });
  });
});

describe('GET /api/catalog/search with MangaDex unavailable', () => {
  it('[NFR-RES-01] MangaDex down keeps the anime block and flags the manga block', async () => {
    await seedAnime(owner, { title: 'Pausetest Anime' });
    const client = new Redis({ url: redis.url, token: redis.token, enableTelemetry: false });
    // The pause set after a 429 (specs 4.4): no call to MangaDex, nothing cached for this query.
    await client.set('ci:pause:mangadex', 1, { ex: 60 });
    try {
      const response = await api.get('/catalog/search?q=pausetest anime');
      expect(response.status).toBe(200);
      // A degraded answer is not kept by the CDN.
      expect(response.headers.get('cache-control')).toBe('no-store');
      const body = catalogSearchResponseSchema.parse(response.body);
      expect(body.anime?.results.map((work) => work.defaultTitle)).toEqual(['Pausetest Anime']);
      expect(body.manga).toEqual({ results: [], hasMore: false, error: 'SOURCE_UNAVAILABLE' });
    } finally {
      await client.del('ci:pause:mangadex');
    }
  });
});
