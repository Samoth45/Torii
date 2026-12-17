// NFR-PERF-03 on a catalog of real size (specs 10, T-304). No real source in tests: the catalog is
// synthetic, with the orders of magnitude of release 2026-47 measured by V-01 (§ 2, § 3, § 8.5):
// 38 519 works, 240 230 synonyms (0 to 124 per work, 1 942 empty lists, about 19 000 that merge
// with another title of the work after app.normalize), titles of 1 to 232 characters, 589 684
// tags among 3 139 values, 30 986 studios, 1 696 excluded and 140 erotic works (D-39).
// Titles mix romaji, English and French with accents, from shared words, so a query matches many
// works, as on the real catalog. The staging smoke test measures the real catalog in addition.
import { createDbClient } from '@torii/db';
import type { DbClient } from '@torii/db';
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import { catalogSearchQuerySchema } from '@torii/shared';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { searchAnimeSql, titleSearchSettings } from '../src/catalog/queries/search-works.query.js';
import { startTestApi } from './support/app.js';
import type { TestApi } from './support/app.js';
import { startTestRedis } from './support/redis.js';
import type { TestRedis } from './support/redis.js';

const WORKS = 38_519;
const SYNONYMS = 240_230;
const TAG_VALUES = 3_139;
const TAGS_PER_WORK = Math.round(589_684 / WORKS);
const STUDIO_VALUES = 3_003;
const EXCLUDED = 1_696;
const EROTICA = 140;

const ROMAJI = (
  'shingeki no kyojin kimetsu yaiba boku hero akademia kaguya sama wa kokurasetai sousou frieren ' +
  'tensei shitara slime datta ken mahou shoujo madoka magica gekijouban seishun buta yarou kanojo ' +
  'okarishimasu tonari kaibutsu kun yakusoku neverland koukaku kidoutai sen chihiro kamikakushi ' +
  'hagane renkinjutsushi ginga eiyuu densetsu uchuu senkan yamato kidou senshi gundam'
).split(' ');
const ENGLISH = (
  'attack on titan the demon slayer my academia love is war beyond journey end that time got ' +
  'reincarnated as a girl magical spirited away fullmetal alchemist legend galactic heroes space ' +
  'battleship mobile suit ghost in shell season movie special final chapter part new world king ' +
  'sword online night blue red'
).split(' ');
const FRENCH = (
  "l'attaque des titans le la les été élève château rêve héros fée forêt épée cœur lumière âme " +
  'gardien dernière étoile voyage enfants du temps île mystérieuse chevaliers zodiaque à travers'
).split(' ');
const SUFFIXES = ['2', 'II', 'Season 3', 'Movie', 'OVA', 'Final Season', ': Part 2', '(2024)'];

/** Deterministic generator (mulberry32): the same catalog on every run. */
const random = (() => {
  let state = 304;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
})();
const pick = <T>(values: readonly T[]): T => values[Math.floor(random() * values.length)]!;
const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

const phrase = (words: readonly string[]): string => {
  // Mostly 2 to 6 words; 1 % of long titles, up to 232 characters (V-01 § 3).
  const length = random() < 0.01 ? 20 + Math.floor(random() * 20) : 1 + Math.floor(random() * 6);
  const title = Array.from({ length }, () => pick(words))
    .map(capitalize)
    .join(' ');
  return (random() < 0.3 ? `${title} ${pick(SUFFIXES)}` : title).slice(0, 232);
};

/** Synonym count: mean of V-01 (6.24), 1 942 empty lists, at most 124. */
const synonymCount = (index: number): number =>
  index < 1_942 ? 0 : Math.min(124, Math.round(-Math.log(1 - random()) * 6.55));

interface Work {
  readonly id: string;
  readonly title: string;
  readonly synonyms: string[];
}

const uuidOf = (index: number) => `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;

/** Known works, so that the timed queries have their expected answer. */
const KNOWN = [
  ['Shingeki no Kyojin', 'Attack on Titan', "L'Attaque des Titans"],
  ['Cowboy Bebop', 'カウボーイビバップ'],
  ['Kimetsu no Yaiba', 'Demon Slayer'],
  ['Sousou no Frieren', "Frieren: Beyond Journey's End"],
];

const buildCatalog = (): Work[] => {
  const works: Work[] = KNOWN.map(([title, ...synonyms], index) => ({
    id: uuidOf(index),
    title: title!,
    synonyms,
  }));
  let synonymsLeft = SYNONYMS - works.reduce((sum, work) => sum + work.synonyms.length, 0);
  for (let index = works.length; index < WORKS; index += 1) {
    const title = phrase(random() < 0.7 ? ROMAJI : ENGLISH);
    const synonyms: string[] = [];
    for (let count = Math.min(synonymCount(index), synonymsLeft); count > 0; count -= 1) {
      const kind = random();
      // About 8 % are the title in another case or without accents (V-01 E-09).
      if (kind < 0.08) synonyms.push(title.toUpperCase());
      else synonyms.push(phrase(kind < 0.5 ? ENGLISH : kind < 0.75 ? FRENCH : ROMAJI));
    }
    synonymsLeft -= synonyms.length;
    works.push({ id: uuidOf(index), title, synonyms });
  }
  return works;
};

const insertCatalog = async (owner: Sql, works: readonly Work[]): Promise<void> => {
  const BATCH = 2_000;
  for (let start = 0; start < works.length; start += BATCH) {
    const batch = works.slice(start, start + BATCH);
    const rows = batch.map((work, offset) => {
      const index = start + offset;
      return {
        work,
        state: index >= 1_000 && index < 1_000 + EXCLUDED ? 'excluded' : 'active',
        rating: index >= 5_000 && index < 5_000 + EROTICA ? 'erotica' : 'safe',
      };
    });
    await owner`insert into app.works ${owner(
      rows.map(({ work, state, rating }) => ({
        id: work.id,
        media_type: 'anime',
        origin: 'anime_dataset',
        state,
        content_rating: rating,
      })),
    )}`;
    await owner`insert into app.anime_dataset_entries ${owner(
      rows.map(({ work }) => ({
        work_id: work.id,
        default_title: work.title,
        type: pick(['TV', 'TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL']),
        episodes: 1 + Math.floor(random() * 50),
        status: pick(['FINISHED', 'FINISHED', 'FINISHED', 'ONGOING', 'UPCOMING']),
        season: pick(['WINTER', 'SPRING', 'SUMMER', 'FALL', 'UNDEFINED']),
        year: 1960 + Math.floor(random() * 67),
        picture_url: 'https://cdn.myanimelist.net/images/anime/1.jpg',
        sources: [],
        synonyms: work.synonyms,
        tags: Array.from(
          new Set(
            Array.from(
              { length: TAGS_PER_WORK },
              () => `tag ${Math.floor(random() ** 2 * TAG_VALUES)}`,
            ),
          ),
        ),
        studios: random() < 0.8 ? [`Studio ${Math.floor(random() * STUDIO_VALUES)}`] : [],
        producers: [],
        related_urls: [],
        fingerprint: 'synthetic',
        release: '2026-47',
      })),
    )}`;
    await owner`insert into app.anime_dataset_scores ${owner(
      rows
        .filter(() => random() < 0.85)
        .map(({ work }) => ({ work_id: work.id, score: (1 + random() * 9).toFixed(2) })),
    )}`;
    // Default title first, then the synonyms, as the import does (2.4).
    const titles = rows.flatMap(({ work }) => [
      { work_id: work.id, title: work.title, is_default: true },
      ...work.synonyms.map((synonym) => ({ work_id: work.id, title: synonym, is_default: false })),
    ]);
    for (let from = 0; from < titles.length; from += 10_000)
      await owner`
        insert into app.anime_title_search (work_id, title, title_norm, is_default)
        select work_id::uuid, title, app.normalize(title), is_default
        from json_to_recordset(${owner.json(titles.slice(from, from + 10_000))}::json)
          as t(work_id text, title text, is_default boolean)
        on conflict (work_id, title_norm) do nothing`;
  }
  await owner`analyze`;
};

let database: TestDatabase;
let redis: TestRedis;
let owner: Sql;
let client: DbClient;
let api: TestApi;

beforeAll(async () => {
  [database, redis] = await Promise.all([startTestDatabase(), startTestRedis()]);
  owner = postgres(database.url, { max: 1, onnotice: () => {} });
  await insertCatalog(owner, buildCatalog());
  client = createDbClient({ kind: 'api', url: database.urlFor('app_api') });
  api = await startTestApi(database, redis);
}, 600_000);

afterAll(async () => {
  await api?.close();
  await client?.close();
  await owner?.end();
  await Promise.all([database?.stop(), redis?.stop()]);
});

/** Varied searches: titles, typos, word starts, short words, accents, filters, orders, pages. */
const SEARCHES = [
  'q=shingeki no kyojin',
  'q=attack on titan',
  `q=${encodeURIComponent("l'attaque des titans")}`,
  'q=cowboy bebob',
  'q=kimets',
  'q=frieren beyond journey',
  'q=k',
  'q=no',
  'q=the',
  'q=season 3',
  `q=${encodeURIComponent('château')}`,
  `q=${encodeURIComponent('カウボーイビバップ')}`,
  'q=gundam&format=movie&sort=year',
  'q=zzzzqqqq',
  'genres=tag%201&genres=tag%202',
  'genres=tag%203&exclude=tag%204&year=2010&season=spring',
  'studio=studio%2012',
  'format=tv&status=finished&sort=title&page=100',
  'sort=year&page=50',
  'q=kyojin&erotica=1&sort=score',
];

interface PlanNode {
  readonly 'Node Type': string;
  readonly 'Relation Name'?: string;
  readonly 'Index Name'?: string;
  readonly Plans?: readonly PlanNode[];
}

const nodesOf = (node: PlanNode): PlanNode[] => [node, ...(node.Plans ?? []).flatMap(nodesOf)];

/** Every node of the plan of a search page, as the API role runs it, with its settings. */
const plan = async (query: Record<string, string>): Promise<PlanNode[]> =>
  client.db.transaction(async (tx) => {
    await tx.execute(titleSearchSettings);
    const [row] = await tx.execute<{ 'QUERY PLAN': [{ Plan: PlanNode }] }>(
      sql`explain (format json) ${searchAnimeSql(catalogSearchQuerySchema.parse(query))}`,
    );
    return nodesOf(row!['QUERY PLAN'][0].Plan);
  });

describe('search on a catalog of real size', () => {
  it('[NFR-PERF-03] search uses the title GIN indexes on the full catalog', async () => {
    const [row] = await owner<{ count: number }[]>`
      select count(*)::int as count from app.anime_title_search`;
    // About 260 000 title rows, as measured on 2026-47 once the duplicates are merged.
    expect(row?.count).toBeGreaterThan(240_000);

    for (const q of ['shingeki no kyojin', 'cowboy bebob', 'kimets', "l'attaque des titans", 'k']) {
      const nodes = await plan({ q });
      const indexes = nodes.map((node) => node['Index Name']);
      expect(
        indexes.some((name) => name === 'anime_title_trgm' || name === 'anime_title_fts'),
      ).toBe(true);
      expect(
        nodes.filter(
          (node) =>
            node['Node Type'] === 'Seq Scan' && node['Relation Name'] === 'anime_title_search',
        ),
      ).toEqual([]);
    }
  });

  it('[NFR-PERF-03] search answers under one second on the full catalog', async () => {
    // NFR-PERF-03 is about the local anime catalog: the anime block alone (T-306).
    const first = (await api.get('/catalog/search?type=anime&q=shingeki no kyojin')).body as {
      anime: { results: { defaultTitle: string }[] };
    };
    expect(first.anime.results[0]?.defaultTitle).toBe('Shingeki no Kyojin');
    // Warm-up round, then three timed rounds.
    for (const query of SEARCHES)
      expect((await api.get(`/catalog/search?type=anime&${query}`)).status).toBe(200);
    const durations: number[] = [];
    for (let round = 0; round < 3; round += 1)
      for (const query of SEARCHES) {
        const started = performance.now();
        const response = await api.get(`/catalog/search?type=anime&${query}`);
        durations.push(performance.now() - started);
        expect(response.status).toBe(200);
      }
    durations.sort((a, b) => a - b);
    const p95 = durations[Math.ceil(durations.length * 0.95) - 1]!;
    expect(p95).toBeLessThan(1_000);
  });
});
