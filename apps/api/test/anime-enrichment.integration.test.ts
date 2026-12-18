// GET /api/anime/:id/enrichment against real Postgres and Redis, Jikan on the recorded Tenrai
// fixtures (T-307, specs 4.3): MyAnimeList ids read in `external_ids`, relations resolved. TMDB on
// its recorded fixtures (T-308): `anime_tmdb_links` read and written as app_api, under its policies.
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

  ids['snkSeason3'] = await seedAnime(owner, {
    title: 'Shingeki no Kyojin Season 3 Part 2',
    year: 2019,
    sourceIds: ['anidb:14444'],
  });
  ids['usagiDrop'] = await seedAnime(owner, {
    title: 'Usagi Drop',
    year: 2011,
    episodes: 11,
    sourceIds: ['anidb:8146'],
  });
  ids['deadSearch'] = await seedAnime(owner, { title: 'Dead search', sourceIds: ['anidb:2'] });
  ids['deadWikidata'] = await seedAnime(owner, { title: 'Dead wikidata', sourceIds: ['anidb:3'] });
  const tmdbLink = (workId: string, origin: string, tmdbId: number, seasonId: number | null) => ({
    work_id: workId,
    tmdb_kind: 'tv',
    tmdb_id: tmdbId,
    tmdb_season_id: seasonId,
    origin,
    verified: origin !== 'search',
    checked_at: new Date('2026-06-01T00:00:00Z'),
    tmdb_fetched_at: origin === 'search' ? new Date('2026-06-01T00:00:00Z') : null,
  });
  for (const row of [
    tmdbLink(ids['snk'], 'wikidata', 1429, null),
    tmdbLink(ids['snkSeason3'], 'wikidata', 1429, 98013),
    tmdbLink(ids['deadSearch'], 'search', 999999999, null),
    { ...tmdbLink(ids['deadWikidata'], 'wikidata', 999999999, 3624), tmdb_season: 2 },
  ]) {
    await owner`insert into app.anime_tmdb_links ${owner(row)}`;
  }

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
    // In French, TMDB's French synopsis (T-308); Jikan's is in English.
    expect(body.synopsis?.language).toBe('fr');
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

  it('[DISPO-01] platforms are listed for the selected country', async () => {
    const { body, cacheControl } = await enrichmentOf(ids['snk']!, 'locale=fr&country=fr');
    expect(body.availabilityStatus).toBe('listed');
    expect(body.availability?.country).toBe('FR');
    expect(body.availability?.providers.map((provider) => provider.name)).toContain('Netflix');
    expect(body.availability?.link).toMatch(/^https:\/\/www\.themoviedb\.org\/tv\/1429/);
    expect(body.bannerUrl).toBe('https://image.tmdb.org/t/p/w1280/rqbCbjB19amtOtFQbb3K2lgm2zv.jpg');
    expect(body.synopsis).toEqual({
      text: expect.stringMatching(/^Dans un monde ravagé par des titans/) as string,
      language: 'fr',
    });
    expect(body.attributions).toContainEqual({ source: 'tmdb', blocks: ['synopsis', 'bannerUrl'] });
    expect(body.attributions).toContainEqual({
      source: 'justwatch',
      via: 'tmdb',
      blocks: ['availability'],
    });
    expect(cacheControl).toBe('public, s-maxage=300, stale-while-revalidate=3600');
  });

  it('[DISPO-01] the country is required for the block and must be an ISO code', async () => {
    const { body } = await enrichmentOf(ids['snk']!, 'locale=fr');
    expect(body.availability).toBeNull();
    expect(body.availabilityStatus).toBe('country_required');
    const invalid = await api.get(`/anime/${ids['snk']}/enrichment?locale=fr&country=XX`);
    expect(invalid.status).toBe(400);
    expect(invalid.body).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
  });

  it('[DISPO-01] season providers are used when the season has some', async () => {
    const { body } = await enrichmentOf(ids['snkSeason3']!, 'locale=fr&country=FR');
    expect(body.availability?.seriesFallback).toBe(false);
    expect(body.availability?.providers.map((provider) => provider.name)).not.toContain(
      'Disney Plus',
    );
    expect(body.synopsis?.text).toMatch(/^Au cours de la dernière bataille/);
    const [row] = await owner`select tmdb_season, tmdb_fetched_at from app.anime_tmdb_links
      where work_id = ${ids['snkSeason3']!}`;
    expect(row?.['tmdb_season']).toBe(3);
    expect(row?.['tmdb_fetched_at']).not.toBeNull();
  });

  it('[DISPO-01] a search match is kept as an unverified search row', async () => {
    const { body } = await enrichmentOf(ids['usagiDrop']!, 'locale=fr&country=FR');
    expect(body.availability?.providers.map((provider) => provider.name)).toContain('Crunchyroll');
    const rows = await owner`select tmdb_kind, tmdb_id, origin, verified,
        tmdb_fetched_at is not null as fetched
      from app.anime_tmdb_links where work_id = ${ids['usagiDrop']!}`;
    expect(rows).toEqual([
      { tmdb_kind: 'tv', tmdb_id: 45213, origin: 'search', verified: false, fetched: true },
    ]);
  });

  it('[DISPO-01] unmapped anime reports unknown availability', async () => {
    const { body } = await enrichmentOf(ids['noMal']!, 'locale=fr&country=FR');
    expect(body.availability).toBeNull();
    expect(body.availabilityStatus).toBe('unknown');
  });

  it('[DISPO-01] a gone TMDB record deletes a search row and resets a wikidata row', async () => {
    for (const work of [ids['deadSearch']!, ids['deadWikidata']!]) {
      const { body } = await enrichmentOf(work, 'locale=fr&country=FR');
      expect(body.availabilityStatus).toBe('unknown');
    }
    const rows = await owner`select work_id, origin, tmdb_season, tmdb_fetched_at
      from app.anime_tmdb_links where work_id in (${ids['deadSearch']!}, ${ids['deadWikidata']!})`;
    expect(rows).toEqual([
      {
        work_id: ids['deadWikidata'],
        origin: 'wikidata',
        tmdb_season: null,
        tmdb_fetched_at: null,
      },
    ]);
  });
});
