// GET /api/anime/:id/enrichment against real Postgres and Redis, Jikan on the recorded Tenrai
// fixtures (T-307, specs 4.3): MyAnimeList ids read in `external_ids`, relations resolved.
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import { animeEnrichmentSchema, mangaWorkId } from '@torii/shared';
import type { AnimeEnrichment } from '@torii/shared';
import postgres from 'postgres';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { startTestApi } from './support/app.js';
import type { TestApi } from './support/app.js';
import { seedAnime } from './support/catalog.js';
import { startTestRedis } from './support/redis.js';
import type { TestRedis } from './support/redis.js';

const SNK_MANGA = '304ceac3-8cdb-4fe7-acf7-2b6ff7a60613';

let database: TestDatabase;
let redis: TestRedis;
let owner: Sql;
let api: TestApi;

const ids: Record<string, string> = {};

beforeAll(async () => {
  [database, redis] = await Promise.all([startTestDatabase(), startTestRedis()]);
  owner = postgres(database.url, { max: 1, onnotice: () => {} });
  api = await startTestApi(database, redis);

  // Attack on Titan: two MyAnimeList ids, the smallest is the recorded one (16498).
  ids['snk'] = await seedAnime(owner, {
    title: 'Shingeki no Kyojin',
    sourceIds: ['mal:16498', 'mal:99999'],
  });
  ids['snk2'] = await seedAnime(owner, {
    title: 'Shingeki no Kyojin Season 2',
    sourceIds: ['mal:25777'],
  });
  ids['ova'] = await seedAnime(owner, {
    title: 'Shingeki no Kyojin OVA',
    state: 'excluded',
    sourceIds: ['mal:18397'],
  });
  ids['erotic'] = await seedAnime(owner, {
    title: 'Shingeki no Kyojin: Kuinaki Sentaku',
    contentRating: 'erotica',
    sourceIds: ['mal:25781'],
  });
  ids['deathNote'] = await seedAnime(owner, { title: 'Death Note', sourceIds: ['mal:1535'] });
  ids['noMal'] = await seedAnime(owner, { title: 'No MyAnimeList id', sourceIds: ['anidb:1'] });

  const manga = mangaWorkId(SNK_MANGA);
  await owner`
    insert into app.works (id, media_type, origin, state, content_rating)
    values (${manga}, 'manga', 'mangadex', 'active', 'safe')`;
  await owner`
    insert into app.external_ids (work_id, media_type, source, value, origin)
    values (${manga}, 'manga', 'mangadex', ${SNK_MANGA}, 'mangadex'),
           (${manga}, 'manga', 'mal', '23390', 'import')`;
});

afterAll(async () => {
  await api?.close();
  await owner?.end();
  await Promise.all([database?.stop(), redis?.stop()]);
});

const enrichmentOf = async (
  id: string,
  query = 'locale=fr',
): Promise<{ body: AnimeEnrichment; cacheControl: string | null }> => {
  const response = await api.get(`/anime/${id}/enrichment?${query}`);
  expect(response.status).toBe(200);
  return {
    body: animeEnrichmentSchema.parse(response.body),
    cacheControl: response.headers.get('cache-control'),
  };
};

describe('GET /api/anime/:id/enrichment', () => {
  it('[CAT-04] relation to a work outside the catalog has no link', async () => {
    const { body, cacheControl } = await enrichmentOf(ids['snk']!);
    expect(body.typedRelations).toEqual([
      {
        type: 'sequel',
        mediaType: 'anime',
        name: 'Shingeki no Kyojin Season 2',
        workId: ids['snk2'],
      },
      {
        type: 'adaptation',
        mediaType: 'manga',
        name: 'Shingeki no Kyojin',
        workId: mangaWorkId(SNK_MANGA),
        mangadexId: SNK_MANGA,
      },
      { type: 'spin_off', mediaType: 'anime', name: 'Shingeki! Kyojin Chuugakkou', workId: null },
    ]);
    expect(body.titles).toEqual({ en: 'Attack on Titan', fr: "L'Attaque des Titans" });
    expect(body.synopsis?.language).toBe('en');
    // Characters and staff of this anime are not recorded: absent, not an error.
    expect(body.characters).toBeNull();
    expect(cacheControl).toBe('public, s-maxage=300, stale-while-revalidate=3600');
  });

  it('[SRC-05] erotic related works appear only with erotica=1', async () => {
    const { body } = await enrichmentOf(ids['snk']!, 'locale=en&erotica=1');
    expect(body.typedRelations?.map((relation) => relation.workId)).toContain(ids['erotic']);
  });

  it('[LANG-02] a work whose default title is the English one gets no French title', async () => {
    const { body } = await enrichmentOf(ids['deathNote']!);
    expect(body.titles).toEqual({ en: 'Death Note' });
  });

  it('[LANG-02] default title alone when localized titles are unavailable', async () => {
    const { body } = await enrichmentOf(ids['noMal']!);
    expect(body.titles).toBeNull();
    expect(body.attributions).toEqual([]);
  });

  it('[SRC-05] an excluded anime answers WORK_NOT_FOUND, a missing locale VALIDATION_FAILED', async () => {
    const excluded = await api.get(`/anime/${ids['ova']}/enrichment?locale=fr`);
    expect(excluded.status).toBe(404);
    expect(excluded.body).toEqual({ error: { code: 'WORK_NOT_FOUND' } });
    const noLocale = await api.get(`/anime/${ids['snk']}/enrichment`);
    expect(noLocale.status).toBe(400);
  });
});
