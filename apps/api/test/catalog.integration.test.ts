// GET /api/catalog/search and GET /api/anime/:id against real Postgres and Redis (T-304, specs 4.3).
import { randomUUID } from 'node:crypto';

import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import { SEARCH_PAGE_SIZE } from '@torii/shared';
import type { AnimeDetails, CatalogSearchResponse, SearchBlock, WorkSummary } from '@torii/shared';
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

beforeAll(async () => {
  [database, redis] = await Promise.all([startTestDatabase(), startTestRedis()]);
  owner = postgres(database.url, { max: 1, onnotice: () => {} });
  api = await startTestApi(database, redis);

  ids['snk'] = await seedAnime(owner, {
    title: 'Shingeki no Kyojin',
    synonyms: ['Attack on Titan', "L'Attaque des Titans", 'Shingeki no Kyojin'],
    tags: ['action', 'dark fantasy'],
    studios: ['Wit Studio'],
    producers: ['Production I.G'],
    year: 2013,
    season: 'SPRING',
    episodes: 25,
    score: 8.5,
    sourceIds: ['mal:16498', 'anilist:16498'],
    relatedUrls: [
      'https://myanimelist.net/anime/25777',
      'https://anilist.co/anime/20958',
      'https://myanimelist.net/anime/99999',
      'https://example.com/anime/1',
      'https://myanimelist.net/anime/16498',
      'https://myanimelist.net/anime/50001',
      'https://myanimelist.net/anime/50002',
      'https://myanimelist.net/anime/50003',
      'https://myanimelist.net/anime/50004',
    ],
  });
  ids['snk2'] = await seedAnime(owner, {
    title: 'Shingeki no Kyojin Season 2',
    synonyms: ['Attack on Titan Season 2'],
    tags: ['action', 'dark fantasy'],
    studios: ['Wit Studio'],
    year: 2017,
    season: 'SPRING',
    score: 8.4,
    // Two URLs of the same work: it is listed once.
    sourceIds: ['mal:25777', 'anilist:20958'],
  });
  ids['bebop'] = await seedAnime(owner, {
    title: 'Cowboy Bebop',
    synonyms: ['カウボーイビバップ'],
    tags: ['action', 'space'],
    studios: ['Sunrise'],
    year: 1998,
    score: 8.8,
  });
  ids['steins'] = await seedAnime(owner, {
    title: 'Steins;Gate',
    synonyms: ['シュタインズ・ゲート'],
    tags: ['sci-fi', 'time travel'],
    studios: ['White Fox'],
    year: 2011,
    score: 9.1,
  });
  ids['erotic'] = await seedAnime(owner, {
    title: 'Titan Erotic Story',
    tags: ['action', 'erotica'],
    contentRating: 'erotica',
    sourceIds: ['mal:50002'],
  });
  ids['excluded'] = await seedAnime(owner, {
    title: 'Titan Hidden Work',
    tags: ['action', 'hentai'],
    state: 'excluded',
    sourceIds: ['mal:50003'],
  });
  ids['retired'] = await seedAnime(owner, {
    title: 'Retired Titan Special',
    type: 'SPECIAL',
    state: 'retired',
    score: null,
    year: null,
    season: 'UNDEFINED',
    episodes: 0,
    pictureUrl:
      'https://raw.githubusercontent.com/cedya77/anime-offline-database/main/pics/no_pic.png',
    sourceIds: ['mal:50004'],
  });
  ids['merged'] = await seedAnime(owner, {
    title: 'Attack on Titan Old Entry',
    state: 'merged',
    mergedInto: ids['snk2'],
    sourceIds: ['mal:50001'],
  });

  // 30 works sharing a tag, with equal scores and unknown scores and years, for orders and pages.
  for (let index = 0; index < 30; index += 1)
    await seedAnime(owner, {
      title: `Filler Work ${String(index).padStart(2, '0')}`,
      tags: ['filler'],
      score: index % 5 === 0 ? null : 5 + (index % 3),
      year: index % 7 === 0 ? null : 2000 + (index % 4),
    });
  await owner`analyze`;
});

afterAll(async () => {
  await api?.close();
  await owner?.end();
  await Promise.all([database?.stop(), redis?.stop()]);
});

const search = async (query: string): Promise<CatalogSearchResponse> => {
  const response = await api.get(`/catalog/search?${query}`);
  expect(response.status).toBe(200);
  return response.body as CatalogSearchResponse;
};

/** The anime block of a search (T-306): the dataset part of the catalog. */
const animeOf = async (query: string): Promise<SearchBlock> => {
  const { anime } = await search(query);
  if (anime === null) throw new Error(`no anime block for ${query}`);
  return anime;
};

const titles = async (query: string): Promise<string[]> =>
  (await animeOf(query)).results.map((work) => work.defaultTitle);

const details = async (id: string, query = '') => {
  const response = await api.get(`/anime/${id}${query}`);
  return { status: response.status, body: response.body as AnimeDetails };
};

describe('GET /api/catalog/search', () => {
  it('[DISC-01] search finds a work by romaji, English or French title', async () => {
    expect((await titles('q=shingeki no kyojin'))[0]).toBe('Shingeki no Kyojin');
    expect((await titles('q=Attack on Titan'))[0]).toBe('Shingeki no Kyojin');
    expect((await titles(`q=${encodeURIComponent("l'attaque des titans")}`))[0]).toBe(
      'Shingeki no Kyojin',
    );
    expect(await titles('q=steins gate')).toContain('Steins;Gate');
    expect(await titles(`q=${encodeURIComponent('シュタインズ・ゲート')}`)).toContain(
      'Steins;Gate',
    );
    // A word of a longer title and the start of a word.
    expect(await titles('q=bebop')).toContain('Cowboy Bebop');
    expect(await titles('q=kyoji')).toContain('Shingeki no Kyojin');
  });

  it('[DISC-01] one-letter typo still matches', async () => {
    expect((await titles('q=cowboy bebob'))[0]).toBe('Cowboy Bebop');
    expect((await titles('q=shingeki no kyojn'))[0]).toBe('Shingeki no Kyojin');
    expect(await titles('q=atack on titan')).toContain('Shingeki no Kyojin');
  });

  it('[DISC-01] a search without match answers an empty page', async () => {
    expect(await search('q=zzqqxxwwvv')).toEqual({
      page: 1,
      anime: { results: [], hasMore: false },
      manga: { results: [], hasMore: false },
    });
  });

  it('[DISC-01] results are work summaries without missing values', async () => {
    const response = await api.get('/catalog/search?q=shingeki no kyojin');
    expect(response.headers.get('cache-control')).toBe(
      'public, s-maxage=300, stale-while-revalidate=3600',
    );
    const [first] = (response.body as CatalogSearchResponse).anime?.results ?? [];
    expect(first).toEqual({
      id: ids['snk']!,
      mediaType: 'anime',
      defaultTitle: 'Shingeki no Kyojin',
      imageUrl: 'https://cdn.myanimelist.net/images/anime/1.jpg',
      format: 'tv',
      total: 25,
      year: 2013,
      season: 'spring',
      tags: ['action', 'dark fantasy'],
      contentRating: 'safe',
      state: 'active',
      updatedAt: expect.any(Number) as number,
    } satisfies WorkSummary);
  });

  it('[DISC-02] combined filters all apply', async () => {
    const filters: [string, string][] = [
      ['type', 'anime'],
      ['format', 'tv'],
      ['status', 'finished'],
      ['year', '2013'],
      ['season', 'spring'],
      ['genres', 'Action'],
      ['genres', 'dark fantasy'],
      ['exclude', 'space'],
      ['studio', 'wit studio'],
    ];
    const query = (...more: [string, string][]) => new URLSearchParams([...filters, ...more]);
    expect(await titles(query().toString())).toEqual(['Shingeki no Kyojin']);
    expect(await titles(query(['q', 'titan']).toString())).toEqual(['Shingeki no Kyojin']);
    // Each filter alone keeps the work out when it does not match.
    for (const [name, value] of [
      ['format', 'movie'],
      ['status', 'ongoing'],
      ['year', '2014'],
      ['season', 'fall'],
    ] as const) {
      const mismatch = query();
      mismatch.set(name, value);
      expect(await titles(mismatch.toString())).toEqual([]);
    }
    for (const extra of [
      ['genres', 'space'],
      ['exclude', 'dark fantasy'],
    ] as [string, string][])
      expect(await titles(query(extra).toString())).toEqual([]);
    const otherStudio = query();
    otherStudio.set('studio', 'sunrise');
    expect(await titles(otherStudio.toString())).toEqual([]);
    expect(await titles('genres=action&exclude=dark%20fantasy')).toEqual(['Cowboy Bebop']);
    // A manga filter does not touch the anime block (T-306).
    expect(await titles('genres=action&demographic=seinen')).toEqual(await titles('genres=action'));
    // An unknown tag gives fewer results, not an error.
    expect(await titles('genres=unknown%20tag')).toEqual([]);
  });

  it('[DISC-02] each order is applied with unknown values last', async () => {
    const fillers = async (sort: string) =>
      (await animeOf(`genres=filler&sort=${sort}`)).results.concat(
        (await animeOf(`genres=filler&sort=${sort}&page=2`)).results,
      );

    const byScore = await fillers('score');
    expect(byScore).toHaveLength(30);
    const scores = await Promise.all(byScore.map((work) => scoreOf(work.id)));
    const known = scores.filter((score) => score !== null);
    expect(known).toEqual([...known].sort((a, b) => b - a));
    expect(scores.slice(known.length).every((score) => score === null)).toBe(true);

    const byYear = (await fillers('year')).map((work) => work.year ?? null);
    const years = byYear.filter((year) => year !== null);
    expect(years).toEqual([...years].sort((a, b) => b - a));
    expect(byYear.slice(years.length).every((year) => year === null)).toBe(true);

    const byTitle = (await fillers('title')).map((work) => work.defaultTitle);
    expect(byTitle).toEqual([...byTitle].sort());

    // Without a query the default order is the score; with one, the relevance.
    expect((await animeOf('genres=filler')).results).toEqual(byScore.slice(0, SEARCH_PAGE_SIZE));
    expect((await titles('q=attack on titan season 2'))[0]).toBe('Shingeki no Kyojin Season 2');
  });

  it('[DISC-02] consecutive pages neither overlap nor skip a work', async () => {
    for (const sort of ['score', 'year', 'title']) {
      const first = await search(`genres=filler&sort=${sort}`);
      const second = await search(`genres=filler&sort=${sort}&page=2`);
      expect(first).toMatchObject({ page: 1, anime: { hasMore: true } });
      expect(first.anime?.results).toHaveLength(SEARCH_PAGE_SIZE);
      expect(second).toMatchObject({ page: 2, anime: { hasMore: false } });
      const seen = [...(first.anime?.results ?? []), ...(second.anime?.results ?? [])].map(
        (work) => work.id,
      );
      expect(new Set(seen).size).toBe(30);
    }
  });

  it('[DISC-01] each media type has its own block, null when the type is not asked for', async () => {
    const all = await search('q=titan');
    expect(all.anime?.results.length).toBeGreaterThan(0);
    // MangaDex answers from recorded fixtures (SOURCES_MODE=fixtures): no manga for this title.
    expect(all.manga).toEqual({ results: [], hasMore: false });
    expect(await search('type=anime&q=titan')).toMatchObject({ manga: null });
    expect(await search('type=manga&q=titan')).toEqual({
      page: 1,
      anime: null,
      manga: { results: [], hasMore: false },
    });
  });

  it('[DISC-02] invalid parameters answer VALIDATION_FAILED', async () => {
    for (const [query, path] of [
      ['sort=relevance', 'sort'],
      ['page=101', 'page'],
      [
        'genres=a&genres=b&genres=c&genres=d&genres=e&genres=f&genres=g&genres=h&genres=i&genres=j&genres=k',
        'genres',
      ],
      ['format=series', 'format'],
    ] as const) {
      const response = await api.get(`/catalog/search?${query}`);
      expect(response).toMatchObject({
        status: 400,
        body: { error: { code: 'VALIDATION_FAILED', details: { paths: [path] } } },
      });
    }
  });

  it('[DISC-07] search hides erotica without erotica=1 and never returns excluded works', async () => {
    expect(await titles('q=titan')).not.toContain('Titan Erotic Story');
    expect(await titles('q=titan erotic story')).not.toContain('Titan Erotic Story');
    expect(await titles('q=titan&erotica=1')).toContain('Titan Erotic Story');
    expect(await titles('q=titan hidden work&erotica=1')).not.toContain('Titan Hidden Work');
    // Retired and merged works are not in the search either.
    expect(await titles('q=retired titan special')).toEqual([]);
  });

  it('[DISC-07] tag filters never reveal excluded or hidden erotic works', async () => {
    expect(await titles('genres=erotica')).toEqual([]);
    expect(await titles('genres=hentai&erotica=1')).toEqual([]);
    expect(await titles('genres=erotica&erotica=1')).toEqual(['Titan Erotic Story']);
  });
});

const scoreOf = async (id: string): Promise<number | null> => {
  const [row] = await owner<{ score: string }[]>`
    select score from app.anime_dataset_scores where work_id = ${id}`;
  return row === undefined ? null : Number(row.score);
};

describe('GET /api/anime/:id', () => {
  it('[CAT-01] active work details hold the dataset fields and our decisions', async () => {
    const { status, body } = await details(ids['snk']!);
    expect(status).toBe(200);
    expect(body).toMatchObject({
      id: ids['snk'],
      mediaType: 'anime',
      defaultTitle: 'Shingeki no Kyojin',
      synonyms: ['Attack on Titan', "L'Attaque des Titans", 'Shingeki no Kyojin'],
      format: 'tv',
      status: 'finished',
      total: 25,
      year: 2013,
      season: 'spring',
      studios: [{ slug: 'wit studio', name: 'Wit Studio' }],
      producers: ['Production I.G'],
      tags: ['action', 'dark fantasy'],
      score: 8.5,
      contentRating: 'safe',
      state: 'active',
    });
    expect(body).not.toHaveProperty('mergedInto');
  });

  it('[CAT-01] excluded work details answer WORK_NOT_FOUND', async () => {
    expect(await api.get(`/anime/${ids['excluded']}`)).toMatchObject({
      status: 404,
      body: { error: { code: 'WORK_NOT_FOUND' } },
    });
    expect(await api.get(`/anime/${randomUUID()}`)).toMatchObject({
      status: 404,
      body: { error: { code: 'WORK_NOT_FOUND' } },
    });
    expect(await api.get('/anime/not-a-uuid')).toMatchObject({
      status: 400,
      body: { error: { code: 'VALIDATION_FAILED' } },
    });
  });

  it('[CAT-01] merged work details carry the target work', async () => {
    const { status, body } = await details(ids['merged']!);
    expect(status).toBe(200);
    expect(body).toMatchObject({ state: 'merged', mergedInto: ids['snk2'] });
  });

  it('[CAT-01] retired work details stay available with their state', async () => {
    const { status, body } = await details(ids['retired']!);
    expect(status).toBe(200);
    expect(body).toMatchObject({
      state: 'retired',
      format: 'special',
      defaultTitle: 'Retired Titan Special',
    });
    // Unknown values are omitted, never null; the dataset placeholder image is not sent.
    for (const missing of ['score', 'year', 'season', 'total', 'imageUrl', 'mergedInto'])
      expect(body).not.toHaveProperty(missing);
  });

  it('[CAT-04] related works are resolved, unknown urls omitted and merged works replaced', async () => {
    const { body } = await details(ids['snk']!);
    // mal:25777 and anilist:20958 → Season 2 once; mal:99999 and the foreign URL are unknown;
    // mal:16498 is the work itself; mal:50001 (merged into Season 2) is already listed;
    // mal:50002 is erotic; mal:50003 is excluded; mal:50004 is retired and kept.
    expect(body.relations.map((relation) => [relation.type, relation.work.id])).toEqual([
      [null, ids['snk2']],
      [null, ids['retired']],
    ]);
    expect(body.relations[0]?.work).toMatchObject({
      defaultTitle: 'Shingeki no Kyojin Season 2',
      year: 2017,
      format: 'tv',
      state: 'active',
    });
    expect(body.relations[1]?.work.state).toBe('retired');
  });

  it('[CAT-04] a related merged work gives way to its target', async () => {
    const id = await seedAnime(owner, {
      title: 'Prequel Pointing To An Old Entry',
      relatedUrls: ['https://myanimelist.net/anime/50001'],
    });
    const { body } = await details(id);
    expect(body.relations.map((relation) => relation.work.id)).toEqual([ids['snk2']]);
  });

  it('[DISC-07] erotic related works are omitted without erotica=1', async () => {
    const listed = async (query: string) =>
      (await details(ids['snk']!, query)).body.relations.map((relation) => relation.work.id);
    expect(await listed('')).not.toContain(ids['erotic']);
    expect(await listed('?erotica=1')).toEqual([ids['snk2'], ids['erotic'], ids['retired']]);
  });
});
