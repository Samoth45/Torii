// GET /api/studios/:slug and the studio names of GET /api/anime/:id against real Postgres
// (T-321, CAT-05, specs 4.3).
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import type { AnimeDetails, StudioResponse } from '@torii/shared';
import postgres from 'postgres';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import namesFile from '../src/catalog/data/company-names.json' with { type: 'json' };
import { startTestApi } from './support/app.js';
import type { TestApi } from './support/app.js';
import { seedAnime } from './support/catalog.js';
import { startTestRedis } from './support/redis.js';
import type { TestRedis } from './support/redis.js';

const ODD_NAME = "l'été d/visual 100% bangkok";

let database: TestDatabase;
let redis: TestRedis;
let owner: Sql;
let api: TestApi;
let bothSpellings: string;

beforeAll(async () => {
  [database, redis] = await Promise.all([startTestDatabase(), startTestRedis()]);
  owner = postgres(database.url, { max: 1, onnotice: () => {} });
  api = await startTestApi(database, redis);
  const mappa = { studios: ['mappa'], producers: ['nhk', "toy's factory"] };
  await seedAnime(owner, { ...mappa, title: 'Middle', year: 2018, score: 9 });
  await seedAnime(owner, { ...mappa, title: 'Newest', year: 2024, score: 7 });
  await seedAnime(owner, { ...mappa, title: 'Undated', year: null, score: null });
  await seedAnime(owner, { ...mappa, title: 'Oldest', year: 2012, score: 8 });
  await seedAnime(owner, { ...mappa, title: 'Erotic', contentRating: 'erotica' });
  await seedAnime(owner, { ...mappa, title: 'Excluded', state: 'excluded' });
  await seedAnime(owner, { ...mappa, title: 'Retired', state: 'retired' });
  await seedAnime(owner, { title: 'Odd', studios: [ODD_NAME] });
  await seedAnime(owner, { title: 'Gone', studios: ['gone studio'], state: 'retired' });
  await seedAnime(owner, {
    title: 'Only erotic',
    studios: ['red studio'],
    contentRating: 'erotica',
  });
  bothSpellings = await seedAnime(owner, {
    title: 'Both spellings',
    studios: ['dōga kōbō', 'doga kobo', 'j.c.staff'],
    producers: ['nhk', "toy's factory"],
  });
  for (let index = 0; index < 30; index += 1)
    await seedAnime(owner, {
      title: `Series ${String(index)}`,
      studios: ['busy studio'],
      year: 2000 + (index % 3),
    });
});

afterAll(async () => {
  await api?.close();
  await owner?.end();
  await Promise.all([database?.stop(), redis?.stop()]);
});

const studio = async (slug: string, query = ''): Promise<StudioResponse> => {
  const response = await api.get(`/studios/${encodeURIComponent(slug)}${query}`);
  expect(response.status).toBe(200);
  return response.body as StudioResponse;
};
const titles = (body: StudioResponse) => body.results.map((work) => work.defaultTitle);

describe('GET /api/studios/:slug', () => {
  it('[CAT-05] studio page lists its works sortable by year', async () => {
    const byYear = await studio('mappa');
    expect(byYear).toMatchObject({ studio: { slug: 'mappa', name: 'MAPPA' }, hasMore: false });
    expect(titles(byYear)).toEqual(['Newest', 'Middle', 'Oldest', 'Undated']);
    expect(titles(await studio('mappa', '?sort=year'))).toEqual(titles(byYear));
    expect(titles(await studio('mappa', '?sort=score'))).toEqual([
      'Middle',
      'Oldest',
      'Newest',
      'Undated',
    ]);
  });

  it('[CAT-05] studio pages hold 24 works without overlap', async () => {
    const first = await studio('busy studio');
    const second = await studio('busy studio', '?page=2');
    expect([first.results.length, first.hasMore]).toEqual([24, true]);
    expect([second.results.length, second.hasMore]).toEqual([6, false]);
    expect(new Set([...titles(first), ...titles(second)]).size).toBe(30);
  });

  it('[CAT-05] studio slug survives a space, a slash, an apostrophe and an accent', async () => {
    const slug = "l'ete d/visual 100% bangkok";
    for (const written of [slug, ODD_NAME, ODD_NAME.toUpperCase()]) {
      const body = await studio(written);
      expect(body.studio.slug).toBe(slug);
      expect(titles(body)).toEqual(['Odd']);
    }
  });

  it('[CAT-05] unknown studio answers STUDIO_NOT_FOUND', async () => {
    for (const slug of ['nobody', 'gone%20studio'])
      expect(await api.get(`/studios/${slug}`)).toMatchObject({
        status: 404,
        body: { error: { code: 'STUDIO_NOT_FOUND' } },
      });
    for (const path of ['mappa?sort=title', 'mappa?page=0', '%20'])
      expect(await api.get(`/studios/${path}`)).toMatchObject({
        status: 400,
        body: { error: { code: 'VALIDATION_FAILED' } },
      });
  });

  it('[DISC-07] erotic works of a studio show only on demand', async () => {
    expect(titles(await studio('mappa', '?erotica=1'))).toContain('Erotic');
    expect(titles(await studio('red studio'))).toEqual([]);
    expect(titles(await studio('red studio', '?erotica=1'))).toEqual(['Only erotic']);
  });

  it('[CAT-05] a studio has the same name on the anime page and on its own page', async () => {
    const response = await api.get(`/anime/${bothSpellings}`);
    const details = response.body as AnimeDetails;
    expect(details.studios).toEqual([
      { slug: 'doga kobo', name: 'Doga Kobo' },
      { slug: 'j.c.staff', name: 'J.C.Staff' },
    ]);
    expect(details.producers).toEqual(['NHK', "Toy's Factory"]);
    for (const listed of details.studios)
      expect((await studio(listed.slug)).studio).toEqual(listed);
  });

  it('[CAT-05] every key of the name list is a normalized name', async () => {
    const names = namesFile.names.map(({ name }) => name);
    const [row] = await owner<{ keys: string[] }[]>`select app.normalize_array(${names}) as keys`;
    expect(row?.keys).toEqual(namesFile.names.map(({ key }) => key));
  });
});
