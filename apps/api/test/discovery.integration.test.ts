// Seasons, rankings and popular works against real Postgres and Redis (T-312, specs 4.3):
// GET /api/anime/seasons/:year/:season, /api/anime/rankings, /api/manga/rankings, /api/popular.
// MangaDex has no recorded page of 24 works: its order is covered by unit tests (manga.test.ts),
// here only the routes and the failure of the source.
import { previousSeason, nextSeason, seasonAt } from '@torii/domain';
import type { AnimeSeason } from '@torii/domain';
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import {
  animeRankingResponseSchema,
  animeSeasonResponseSchema,
  mangaRankingResponseSchema,
  popularAnimeSchema,
} from '@torii/shared';
import { Redis } from '@upstash/redis';
import postgres from 'postgres';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { startTestApi } from './support/app.js';
import type { TestApi } from './support/app.js';
import { seedAnime } from './support/catalog.js';
import type { SeedAnime } from './support/catalog.js';
import { startTestRedis } from './support/redis.js';
import type { TestRedis } from './support/redis.js';

const CATALOGS = [
  'mal',
  'anilist',
  'kitsu',
  'anidb',
  'ann',
  'simkl',
  'livechart',
  'anisearch',
  'anime_planet',
  'animecountdown',
];

let database: TestDatabase;
let redis: TestRedis;
let owner: Sql;
let api: TestApi;
let nextId = 1;

/** A work listed by `catalogs` catalogs of the dataset. */
const seed = (anime: SeedAnime, catalogs = 10): Promise<string> => {
  const value = String(nextId++);
  return seedAnime(owner, {
    ...anime,
    sourceIds: CATALOGS.slice(0, catalogs).map((source) => `${source}:${value}`),
  });
};

const inSeason = ({ year, season }: AnimeSeason) => ({ year, season: season.toUpperCase() });
const current = seasonAt(Date.now());
const previous = previousSeason(current);

beforeAll(async () => {
  [database, redis] = await Promise.all([startTestDatabase(), startTestRedis()]);
  owner = postgres(database.url, { max: 1, onnotice: () => {} });
  api = await startTestApi(database, redis);

  // Spring 2010: the season view.
  await seed({ title: 'Known Good', score: 8 });
  await seed({ title: 'Known Best', score: 9 });
  await seed({ title: 'Known Movie', score: 8.5, type: 'MOVIE' });
  await seed({ title: 'Unknown Perfect', score: 10 }, 6);
  await seed({ title: 'Announced Perfect', score: 10, status: 'UPCOMING' });
  await seed({ title: 'Élan Without Score', score: null });
  await seed({ title: 'Erotic Work', score: 9.9, contentRating: 'erotica' });
  await seed({ title: 'Excluded Work', score: 9.9, state: 'excluded' });
  await seed({ title: 'Retired Work', score: 9.9, state: 'retired' });
  await seed({ title: 'Other Year', score: 8.7, year: 2011 });

  // Seasons around today: the popular view.
  await seed({ title: 'Current Hit', score: 7.5, status: 'ONGOING', ...inSeason(current) });
  await seed({ title: 'Previous Hit', score: 7.9, ...inSeason(previous) });
  await seed({ title: 'Older Hit', score: 8, ...inSeason(previousSeason(previous)) });
  await seed({ title: 'Next Hit', score: 8, ...inSeason(nextSeason(current)) });
  await seed({ title: 'Current Obscure', score: 10, ...inSeason(current) }, 1);
  await seed({
    title: 'Current Upcoming',
    score: 10,
    status: 'UPCOMING',
    ...inSeason(current),
  });

  // Ties for the pages of the ranking, all in 1990.
  for (let index = 0; index < 30; index += 1)
    await seed({ title: `Tied ${String(index)}`, score: 6, year: 1990 });
  await owner`analyze`;
});

afterAll(async () => {
  await api?.close();
  await owner?.end();
  await Promise.all([database?.stop(), redis?.stop()]);
});

const ranking = async (query = '') => {
  const response = await api.get(`/anime/rankings?${query}`);
  expect(response.status).toBe(200);
  return animeRankingResponseSchema.parse(response.body);
};
const titlesOf = (works: readonly { defaultTitle: string }[]) =>
  works.map((work) => work.defaultTitle);

describe('GET /api/anime/seasons/:year/:season', () => {
  it('[DISC-03] a season lists all its works, reliable scores first then by title', async () => {
    const response = await api.get('/anime/seasons/2010/spring');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe(
      'public, s-maxage=300, stale-while-revalidate=3600',
    );
    expect(titlesOf(animeSeasonResponseSchema.parse(response.body))).toEqual([
      'Known Best',
      'Known Movie',
      'Known Good',
      // Upcoming works are part of the season (DISC-03), their score does not order them.
      'Announced Perfect',
      'Élan Without Score',
      'Unknown Perfect',
    ]);
  });

  it('[DISC-03] an empty season is an empty list, an invalid one is refused', async () => {
    expect(await api.get('/anime/seasons/1950/fall')).toMatchObject({ status: 200, body: [] });
    for (const path of ['2010/autumn', '10/spring', 'abcd/spring', '2101/fall'])
      expect(await api.get(`/anime/seasons/${path}`)).toMatchObject({
        status: 400,
        body: { error: { code: 'VALIDATION_FAILED' } },
      });
  });

  it('[DISC-07] erotica shows in a season with erotica=1 only', async () => {
    const shown = await api.get('/anime/seasons/2010/spring?erotica=1');
    expect(titlesOf(animeSeasonResponseSchema.parse(shown.body))[0]).toBe('Erotic Work');
  });
});

describe('GET /api/anime/rankings', () => {
  it('[DISC-04] anime ranking is ordered by dataset score', async () => {
    const page = await ranking();
    expect(page).toMatchObject({ source: 'anime_dataset', page: 1, hasMore: true });
    // Neither upcoming works nor works of fewer than 7 catalogs, whatever their score.
    expect(
      page.results.slice(0, 4).map((work) => [work.rank, work.defaultTitle, work.score]),
    ).toEqual([
      [1, 'Known Best', 9],
      [2, 'Other Year', 8.7],
      [3, 'Known Movie', 8.5],
      [4, expect.any(String), 8],
    ]);
  });

  it('[DISC-04] format and year filter the ranking and restart its ranks', async () => {
    const movies = await ranking('format=movie&year=2010');
    expect(movies.results.map((work) => [work.rank, work.defaultTitle])).toEqual([
      [1, 'Known Movie'],
    ]);
    expect(titlesOf((await ranking('year=2011')).results)).toEqual(['Other Year']);
    expect((await api.get('/anime/rankings?format=vhs')).status).toBe(400);
  });

  it('[DISC-04] pages of tied works neither overlap nor skip a work', async () => {
    const [first, second] = [await ranking('year=1990'), await ranking('year=1990&page=2')];
    expect([first.results.length, first.hasMore]).toEqual([24, true]);
    expect([second.results.length, second.hasMore]).toEqual([6, false]);
    expect(second.results[0]?.rank).toBe(25);
    expect(new Set([...first.results, ...second.results].map((work) => work.id)).size).toBe(30);
  });
});

describe('GET /api/popular', () => {
  it('[DISC-06] popular anime are the best scores of the current and previous seasons', async () => {
    const response = await api.get('/popular?type=anime');
    expect(response.status).toBe(200);
    const popular = popularAnimeSchema.parse(response.body);
    expect(popular.source).toBe('anime_dataset');
    expect(popular.seasons).toEqual([current, previous]);
    expect(titlesOf(popular.results)).toEqual(['Previous Hit', 'Current Hit']);
    expect((await api.get('/popular')).status).toBe(400);
  });
});

describe('manga rankings without MangaDex', () => {
  it('[DISC-05] the ranking route is not taken for a manga id', async () => {
    const response = await api.get('/manga/rankings');
    expect(response.status).toBe(200);
    expect(mangaRankingResponseSchema.parse(response.body).source).toBe('mangadex');
  });

  it('[NFR-RES-01] MangaDex paused: manga orders answer 503, popular anime stay served', async () => {
    const client = new Redis({ url: redis.url, token: redis.token });
    await client.flushdb();
    await client.set('ci:pause:mangadex', '1', { ex: 60 });
    for (const path of ['/manga/rankings', '/popular?type=manga'])
      expect(await api.get(path)).toMatchObject({
        status: 503,
        body: { error: { code: 'SOURCE_UNAVAILABLE' } },
      });
    expect((await api.get('/popular?type=anime')).status).toBe(200);
  });
});
