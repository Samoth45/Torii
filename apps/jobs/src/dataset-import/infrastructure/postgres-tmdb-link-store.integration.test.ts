import { randomUUID } from 'node:crypto';

import { createDbClient } from '@torii/db';
import type { DbClient } from '@torii/db';
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { mapAnimeToTmdb } from '../application/map-anime-to-tmdb.js';
import type { TmdbLink, TmdbTarget } from '../application/ports.js';
import { PostgresTmdbLinkStore } from './postgres-tmdb-link-store.js';

// Synthetic identifiers only (D-41): never values of Wikidata or Anime-Lists.
let database: TestDatabase;
let admin: postgres.Sql;
let client: DbClient;
let store: PostgresTmdbLinkStore;

beforeAll(async () => {
  database = await startTestDatabase();
  admin = postgres(database.url, { max: 1, onnotice: () => {} });
  client = createDbClient({ kind: 'import', url: database.urlFor('app_import') });
  store = new PostgresTmdbLinkStore(client.db);
});

afterAll(async () => {
  await client?.close();
  await admin?.end();
  await database?.stop();
});

beforeEach(async () => {
  await admin`truncate app.works, app.job_runs cascade`;
});

const work = async (ids: readonly string[], type = 'TV'): Promise<string> => {
  const id = randomUUID();
  await admin`insert into app.works (id, media_type, origin) values (${id}, 'anime', 'anime_dataset')`;
  await admin`insert into app.anime_dataset_entries (work_id, default_title, type, sources, fingerprint, release)
    values (${id}, 'Title', ${type}, '{}', 'f', '2026-48')`;
  for (const sourceId of ids) {
    const [source = '', value = ''] = sourceId.split(':');
    await admin`insert into app.external_ids (work_id, media_type, source, value, origin)
      values (${id}, 'anime', ${source}, ${value}, 'dataset')`;
  }
  return id;
};

const existing = async (workId: string, origin: string, tmdbId: number, extra = {}) => {
  const row = {
    work_id: workId,
    tmdb_kind: 'tv',
    tmdb_id: tmdbId,
    origin,
    verified: origin !== 'search',
    checked_at: new Date('2026-11-01T00:00:00Z'),
    ...extra,
  };
  await admin`insert into app.anime_tmdb_links ${admin(row)}`;
};

const tv = (tmdbId: number, fields: Partial<TmdbTarget> = {}): TmdbTarget => ({
  kind: 'tv',
  tmdbId,
  season: null,
  seasonId: null,
  offset: null,
  ...fields,
});

const link = (
  workId: string,
  origin: TmdbLink['origin'],
  target: TmdbTarget,
  ref = origin === 'wikidata' ? 'wikidata:Q900001' : 'anime-lists:sha1',
): TmdbLink => ({ workId, origin, target, ref });

const links = () =>
  admin`select xmin::text, work_id::text, tmdb_kind, tmdb_id, tmdb_season, tmdb_season_id,
    episode_offset, origin, mapping_ref, tmdb_fetched_at from app.anime_tmdb_links order by work_id`;

const linkOf = async (workId: string) =>
  (
    await admin`select tmdb_id, tmdb_season, tmdb_season_id, episode_offset, origin, mapping_ref
      from app.anime_tmdb_links where work_id = ${workId}`
  )[0];

describe('anime to TMDB links', () => {
  it('[D-41] links follow the priority manual > wikidata > mapping > search', async () => {
    const manual = await work(['mal:900001']);
    const searched = await work(['mal:900002']);
    const both = await work(['mal:900003', 'anidb:900003']);
    const mappedOnly = await work(['anidb:900004']);
    await existing(manual, 'manual', 1);
    await existing(searched, 'search', 2, { tmdb_fetched_at: new Date('2026-11-01T00:00:00Z') });

    const counts = await store.writeLinks({
      wikidata: [
        link(manual, 'wikidata', tv(10)),
        link(searched, 'wikidata', tv(20)),
        link(both, 'wikidata', tv(30)),
      ],
      mapping: [link(both, 'mapping', tv(31)), link(mappedOnly, 'mapping', tv(40))],
      animeListsEnabled: true,
    });
    expect(await linkOf(manual)).toMatchObject({ tmdb_id: 1, origin: 'manual' });
    expect(await linkOf(searched)).toMatchObject({ tmdb_id: 20, origin: 'wikidata' });
    expect(await linkOf(both)).toMatchObject({ tmdb_id: 30, origin: 'wikidata' });
    expect(await linkOf(mappedOnly)).toMatchObject({
      tmdb_id: 40,
      origin: 'mapping',
      mapping_ref: 'anime-lists:sha1',
    });
    expect(counts).toEqual({
      added: 2,
      updated: 1,
      deleted: 0,
      rowsByOrigin: { manual: 1, wikidata: 2, mapping: 1 },
    });
    const [replaced] = await admin`select tmdb_fetched_at, verified from app.anime_tmdb_links
      where work_id = ${searched}`;
    expect(replaced).toEqual({ tmdb_fetched_at: null, verified: true });
  });

  it('[D-41] an unchanged link is not rewritten, even from a new version of the file', async () => {
    const first = await work(['mal:900010']);
    const second = await work(['anidb:900011']);
    const plan = (sha: string) => ({
      wikidata: [link(first, 'wikidata', tv(10))],
      mapping: [link(second, 'mapping', tv(11, { season: 1, offset: 0 }), `anime-lists:${sha}`)],
      animeListsEnabled: true,
    });
    await store.writeLinks(plan('sha1'));
    const before = await links();
    const counts = await store.writeLinks(plan('sha2'));
    expect(counts).toMatchObject({ added: 0, updated: 0, deleted: 0 });
    expect(await links()).toEqual(before);
  });

  it('[D-41] a source read in full removes the rows it no longer gives, a failed one keeps them', async () => {
    const fromWikidata = await work(['mal:900020']);
    const fromMapping = await work(['anidb:900021']);
    await store.writeLinks({
      wikidata: [link(fromWikidata, 'wikidata', tv(20))],
      mapping: [link(fromMapping, 'mapping', tv(21, { season: 1, offset: 0 }))],
      animeListsEnabled: true,
    });
    // Both sources failed: nothing moves.
    const kept = await store.writeLinks({ wikidata: null, mapping: null, animeListsEnabled: true });
    expect(kept).toMatchObject({ deleted: 0, rowsByOrigin: { wikidata: 1, mapping: 1 } });
    // Read in full, without these works: their rows go.
    const removed = await store.writeLinks({ wikidata: [], mapping: [], animeListsEnabled: true });
    expect(removed).toEqual({ added: 0, updated: 0, deleted: 2, rowsByOrigin: {} });
  });

  it('[D-41] Anime-Lists disabled deletes every mapping row', async () => {
    const mapped = await work(['anidb:900030']);
    const manual = await work(['anidb:900031']);
    await existing(manual, 'manual', 3);
    await store.writeLinks({
      wikidata: [],
      mapping: [link(mapped, 'mapping', tv(30, { season: 1, offset: 0 }))],
      animeListsEnabled: true,
    });
    const counts = await store.writeLinks({
      wikidata: null,
      mapping: null,
      animeListsEnabled: false,
    });
    expect(counts).toMatchObject({ deleted: 1, rowsByOrigin: { manual: 1 } });
  });

  it('[D-41] a Wikidata season keeps its converted number and the Anime-Lists offset of that season', async () => {
    const seasonal = await work(['mal:900040', 'anidb:900040']);
    const plan = (mapping: TmdbLink[] | null) => ({
      wikidata: [link(seasonal, 'wikidata', tv(40, { seasonId: 4004 }))],
      mapping,
      animeListsEnabled: true,
    });
    await store.writeLinks(plan([link(seasonal, 'mapping', tv(40, { season: 2, offset: 13 }))]));
    // No converted season yet: Wikidata cannot say it is the same season, no offset.
    expect(await linkOf(seasonal)).toMatchObject({ tmdb_season: null, episode_offset: null });
    // The API converts the season id (2.4).
    await admin`update app.anime_tmdb_links set tmdb_season = 2, tmdb_fetched_at = now()
      where work_id = ${seasonal}`;
    const counts = await store.writeLinks(
      plan([link(seasonal, 'mapping', tv(40, { season: 2, offset: 13 }))]),
    );
    expect(counts).toMatchObject({ updated: 1 });
    expect(await linkOf(seasonal)).toMatchObject({
      origin: 'wikidata',
      tmdb_season: 2,
      tmdb_season_id: 4004,
      episode_offset: 13,
    });
    // Anime-Lists not read: the offset stays; another season: no offset.
    expect(await store.writeLinks(plan(null))).toMatchObject({ updated: 0 });
    await store.writeLinks(plan([link(seasonal, 'mapping', tv(40, { season: 3, offset: 25 }))]));
    expect(await linkOf(seasonal)).toMatchObject({ tmdb_season: 2, episode_offset: null });
  });
});

describe('anime to TMDB mapping run', () => {
  it('[NFR-OPS-01] mapping run is recorded in job_runs', async () => {
    const workId = await work(['mal:900050', 'anidb:900051'], 'MOVIE');
    const report = await mapAnimeToTmdb({
      wikidata: {
        statements: (key) =>
          Promise.resolve({
            ok: true,
            value: key === 'mal' ? [{ key, value: '900050', item: 'Q900050', movie: 5050 }] : [],
          }),
      },
      animeLists: {
        read: () =>
          Promise.resolve({
            ok: true,
            value: {
              sha256: 'sha1',
              entries: [
                {
                  anidbId: '900051',
                  tmdbTv: 5051,
                  tmdbSeason: '0',
                  tmdbOffset: '',
                  tmdbMovies: [],
                },
              ],
            },
          }),
      },
      store,
      animeListsEnabled: true,
    });
    expect(report.status).toBe('succeeded');
    expect(await linkOf(workId)).toMatchObject({ tmdb_id: 5050, origin: 'wikidata' });
    const runs =
      await admin`select job, status, error, finished_at is not null as finished, counters
      from app.job_runs`;
    expect(runs).toMatchObject([
      {
        job: 'tmdb_mapping',
        status: 'succeeded',
        error: null,
        finished: true,
        counters: {
          added: 1,
          rows_wikidata: 1,
          season_zero_movies_skipped: 1,
          failed_sources: [],
        },
      },
    ]);
  });
});
