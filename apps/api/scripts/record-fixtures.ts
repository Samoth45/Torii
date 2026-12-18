// Records real source responses as test fixtures (NFR-MAINT-02, T-305), into
// `apps/api/test/fixtures/<source>/`. LOCAL ONLY: it calls the real source, which tests and CI
// never do. Run on purpose: `pnpm --filter @torii/api record-fixtures mangadex|jikan|tmdb`.
//
// TMDB (T-308): `TMDB_API_TOKEN` in a header, never in the URL. Every `overview` cut to 120
// characters, season episodes kept to 2, search results to 3, watch providers to FR, US and JP.
//
// Jikan (T-307): Tenrai API (ADR-029), same reduction as V-08 (`scripts/V-08/v08_fixtures.py`):
// synopsis and background cut to 120 characters, 4 relation groups of 2 entries, 3 characters
// with 2 voice actors each, 3 staff members.
//
// MangaDex: same reduction as V-07 (fixtures README): lists keep 3 works (`total`, `limit` and `offset`
// unchanged), descriptions and biographies cut to 120 characters in `en`, `fr`, `ja` and `ja-ro`
// only (emptied for a pornographic work), details keep 2 `manga` relations. Nothing else changes.
// Each file starts with `_fixture`: exact request, status, date. No image is ever downloaded.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MANGADEX_API = 'https://api.mangadex.org';
/** Below the shared quota of 4 calls per second (specs 4.4): one call every 600 ms. */
const PAUSE_MS = 600;
const KEPT_LANGUAGES = new Set(['en', 'fr', 'ja', 'ja-ro']);
const KEPT_LIST_ITEMS = 3;
const KEPT_MANGA_RELATIONS = 2;
const TEXT_LIMIT = 120;

const RANKED = [
  '1044287a-73df-48d0-b0b2-5327f32dd651',
  'a9dd451c-3c45-4d66-a818-4e1b78855838',
  '0d4b349e-b7a2-4d63-9ce0-f864e790c4a2',
];
const DETAIL_INCLUDES = 'includes[]=cover_art&includes[]=author&includes[]=artist';
const SAFE = 'contentRating[]=safe&contentRating[]=suggestive';

/** The requests the MangaDex adapter makes, as its tests read them. */
const MANGADEX_REQUESTS: readonly { file: string; path: string }[] = [
  {
    file: 'search-order-rating.json',
    path: `/manga?order[rating]=desc&limit=100&${SAFE}&includes[]=cover_art`,
  },
  {
    file: 'search-order-followedCount.json',
    path: `/manga?order[followedCount]=desc&limit=100&${SAFE}&includes[]=cover_art`,
  },
  {
    file: 'statistics-manga.json',
    path: `/statistics/manga?${RANKED.map((id) => `manga[]=${id}`).join('&')}`,
  },
  { file: 'statistics-manga-detail.json', path: `/statistics/manga/${RANKED[0]}` },
  {
    file: 'manga-detail.json',
    path: `/manga/32d76d19-8a05-4db0-9fc2-e0b0648fe9d0?${DETAIL_INCLUDES}`,
  },
  {
    file: 'manga-detail-pornographic.json',
    path: `/manga/c2c8e42b-b242-4c69-ad99-6b3ce4ad55de?${DETAIL_INCLUDES}`,
  },
];

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const cutTexts = (texts: unknown, empty: boolean): unknown => {
  if (!isObject(texts)) return texts;
  return Object.fromEntries(
    Object.entries(texts)
      .filter(([language]) => KEPT_LANGUAGES.has(language))
      .map(([language, text]) => {
        if (empty) return [language, '[vidé pour la fixture]'];
        const value = String(text);
        return [language, value.length > TEXT_LIMIT ? `${value.slice(0, TEXT_LIMIT)}…` : value];
      }),
  );
};

const reduceManga = (manga: unknown, isDetail: boolean): unknown => {
  if (!isObject(manga) || !isObject(manga.attributes)) return manga;
  const pornographic = manga.attributes.contentRating === 'pornographic';
  const relationships: unknown[] = Array.isArray(manga.relationships) ? manga.relationships : [];
  let mangaRelations = 0;
  return {
    ...manga,
    attributes: {
      ...manga.attributes,
      description: cutTexts(manga.attributes.description, pornographic),
    },
    relationships: relationships
      .filter((relation) => {
        if (!isDetail || !isObject(relation) || relation.type !== 'manga') return true;
        mangaRelations += 1;
        return mangaRelations <= KEPT_MANGA_RELATIONS;
      })
      .map((relation) =>
        isObject(relation) && isObject(relation.attributes) && 'biography' in relation.attributes
          ? {
              ...relation,
              attributes: {
                ...relation.attributes,
                biography: cutTexts(relation.attributes.biography, pornographic),
              },
            }
          : relation,
      ),
  };
};

const reduce = (body: Json): Json => {
  if (Array.isArray(body.data)) {
    return {
      ...body,
      data: body.data.slice(0, KEPT_LIST_ITEMS).map((item) => reduceManga(item, false)),
    };
  }
  if (isObject(body.data)) return { ...body, data: reduceManga(body.data, true) };
  return body;
};

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const recordMangaDex = async (folder: string, userAgent: string): Promise<void> => {
  for (const [index, request] of MANGADEX_REQUESTS.entries()) {
    if (index > 0) await sleep(PAUSE_MS);
    const url = new URL(`${MANGADEX_API}${request.path}`).toString();
    // Only the User-Agent: no cookie, no Referer, no Via (V-07 § 4).
    const response = await fetch(url, {
      headers: { 'User-Agent': userAgent, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 429 || response.status === 403) {
      throw new Error(`MangaDex answered ${response.status}: stop, wait, retry later (specs 4.4)`);
    }
    const body = (await response.json()) as Json;
    const fixture = {
      _fixture: {
        source: 'api.mangadex.org',
        request: url,
        status: response.status,
        recorded: new Date().toISOString().slice(0, 10),
        note: 'réduite, voir README.md',
      },
      ...reduce(body),
    };
    writeFileSync(join(folder, request.file), `${JSON.stringify(fixture, null, 2)}\n`);
    console.log(`${response.status} ${request.file}`);
  }
};

const TENRAI_API = 'https://api.tenrai.org/v1';
/** Tenrai allows 4 calls per second, our outbound quota is 2 (specs 4.4): one call every 1.1 s. */
const JIKAN_PAUSE_MS = 1_100;

const cut = (text: unknown): unknown =>
  typeof text === 'string' && text.length > TEXT_LIMIT ? `${text.slice(0, TEXT_LIMIT)}…` : text;

const reduceRelations = (relations: unknown): unknown =>
  Array.isArray(relations)
    ? (relations as unknown[])
        .slice(0, 4)
        .map((group: unknown) =>
          isObject(group) && Array.isArray(group.entry)
            ? { ...group, entry: group.entry.slice(0, 2) }
            : group,
        )
    : relations;

const reduceFull = (body: Json): Json =>
  isObject(body.data)
    ? {
        data: {
          ...body.data,
          synopsis: cut(body.data.synopsis),
          background: cut(body.data.background),
          relations: reduceRelations(body.data.relations),
        },
      }
    : body;

const listOf = (body: Json): unknown[] => (Array.isArray(body.data) ? body.data : []);

/** The requests the Jikan adapter makes, as its tests read them (fixtures README). */
const JIKAN_REQUESTS: readonly { file: string; path: string; reduce: (body: Json) => Json }[] = [
  { file: 'anime-full.json', path: '/anime/16498/full', reduce: reduceFull },
  { file: 'anime-full-default-is-english.json', path: '/anime/1535/full', reduce: reduceFull },
  { file: 'anime-full-r-plus.json', path: '/anime/11617/full', reduce: reduceFull },
  {
    file: 'anime-relations.json',
    path: '/anime/16498/relations',
    reduce: (body) => ({ data: reduceRelations(body.data) }),
  },
  {
    file: 'anime-characters.json',
    path: '/anime/52991/characters',
    reduce: (body) => ({
      data: listOf(body)
        .slice(0, 3)
        .map((character) =>
          isObject(character) && Array.isArray(character.voice_actors)
            ? { ...character, voice_actors: character.voice_actors.slice(0, 2) }
            : character,
        ),
    }),
  },
  {
    file: 'anime-staff.json',
    path: '/anime/52991/staff',
    reduce: (body) => ({ data: listOf(body).slice(0, 3) }),
  },
  { file: 'error-not-found.json', path: '/anime/999999999/full', reduce: (body) => body },
];

const recordJikan = async (folder: string, userAgent: string): Promise<void> => {
  for (const [index, request] of JIKAN_REQUESTS.entries()) {
    if (index > 0) await sleep(JIKAN_PAUSE_MS);
    const url = `${TENRAI_API}${request.path}`;
    const response = await fetch(url, {
      headers: { 'User-Agent': userAgent, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 429) {
      throw new Error('Tenrai answered 429: stop, wait for Retry-After, retry later (specs 4.4)');
    }
    const fixture = {
      _fixture: {
        source: 'api.tenrai.org',
        request: url,
        status: response.status,
        recorded: new Date().toISOString().slice(0, 10),
        note: 'réduite, voir README.md',
      },
      ...request.reduce((await response.json()) as Json),
    };
    writeFileSync(join(folder, request.file), `${JSON.stringify(fixture, null, 2)}\n`);
    console.log(`${response.status} ${request.file}`);
  }
};

const TMDB_API = 'https://api.themoviedb.org/3';
/** Our outbound quota is 20 calls per second (specs 4.4): one call every 250 ms is far below. */
const TMDB_PAUSE_MS = 250;
/** Countries kept in a watch providers answer (T-308 tests: FR, plus two others). */
const KEPT_COUNTRIES = new Set(['FR', 'US', 'JP']);
const KEPT_EPISODES = 2;
const KEPT_SEARCH_RESULTS = 3;

/** Every `overview` cut to 120 characters, at any depth (series, seasons, episodes). */
const cutOverviews = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(cutOverviews);
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      key === 'overview' ? cut(item) : cutOverviews(item),
    ]),
  );
};

const reduceTmdb = (body: Json): Json => {
  const reduced = cutOverviews(body) as Json;
  if (Array.isArray(reduced.episodes)) reduced.episodes = reduced.episodes.slice(0, KEPT_EPISODES);
  if (Array.isArray(reduced.results)) {
    reduced.results = reduced.results.slice(0, KEPT_SEARCH_RESULTS);
  } else if (isObject(reduced.results)) {
    reduced.results = Object.fromEntries(
      Object.entries(reduced.results).filter(([country]) => KEPT_COUNTRIES.has(country)),
    );
  }
  return reduced;
};

/**
 * The requests the TMDB adapter makes, as its tests read them (T-308, fixtures README). Works
 * taken from V-03 (`docs/verifications/V-03-data/`): Attack on Titan season 3 (sequel, season
 * providers), Steel Ball Run season 6 (season without providers), Clannad After Story (no offer
 * in France), Usagi Drop (TV search), K-On! Movie (film attached to season 0, movie search),
 * Match Shoujo PV (search without result).
 */
const TMDB_REQUESTS: readonly { file: string; path: string }[] = [
  { file: 'tv-1429-fr.json', path: '/tv/1429?language=fr-FR' },
  { file: 'tv-1429-season-3-fr.json', path: '/tv/1429/season/3?language=fr-FR' },
  { file: 'tv-1429-season-3-en.json', path: '/tv/1429/season/3?language=en-US' },
  { file: 'tv-1429-watch-providers.json', path: '/tv/1429/watch/providers' },
  { file: 'tv-1429-season-3-watch-providers.json', path: '/tv/1429/season/3/watch/providers' },
  { file: 'tv-45790-fr.json', path: '/tv/45790?language=fr-FR' },
  { file: 'tv-45790-watch-providers.json', path: '/tv/45790/watch/providers' },
  { file: 'tv-45790-season-6-watch-providers.json', path: '/tv/45790/season/6/watch/providers' },
  { file: 'tv-24835-fr.json', path: '/tv/24835?language=fr-FR' },
  { file: 'tv-24835-watch-providers.json', path: '/tv/24835/watch/providers' },
  { file: 'tv-24835-season-2-watch-providers.json', path: '/tv/24835/season/2/watch/providers' },
  {
    file: 'search-tv-usagi-drop.json',
    path: '/search/tv?query=Usagi+Drop&first_air_date_year=2011',
  },
  { file: 'tv-45213-fr.json', path: '/tv/45213?language=fr-FR' },
  { file: 'tv-45213-watch-providers.json', path: '/tv/45213/watch/providers' },
  {
    file: 'search-movie-k-on-movie.json',
    path: '/search/movie?query=K-On%21+Movie&primary_release_year=2011',
  },
  { file: 'movie-120811-fr.json', path: '/movie/120811?language=fr-FR' },
  { file: 'movie-120811-watch-providers.json', path: '/movie/120811/watch/providers' },
  {
    file: 'search-tv-match-shoujo-pv.json',
    path: '/search/tv?query=Match+Shoujo+PV&first_air_date_year=2016',
  },
  {
    file: 'search-movie-match-shoujo-pv.json',
    path: '/search/movie?query=Match+Shoujo+PV&primary_release_year=2016',
  },
];

const recordTmdb = async (folder: string, userAgent: string): Promise<void> => {
  const token = process.env.TMDB_API_TOKEN;
  if (token === undefined || token === '') {
    throw new Error('TMDB_API_TOKEN is required (root .env): the API read access token');
  }
  for (const [index, request] of TMDB_REQUESTS.entries()) {
    if (index > 0) await sleep(TMDB_PAUSE_MS);
    const url = `${TMDB_API}${request.path}`;
    // The token goes in a header only: it never appears in the recorded request (V-09 § 3.6).
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        'User-Agent': userAgent,
        Accept: 'application/json',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 429) {
      throw new Error('TMDB answered 429: stop, wait for Retry-After, retry later (specs 4.4)');
    }
    if (response.status === 401) throw new Error('TMDB answered 401: check TMDB_API_TOKEN');
    const fixture = {
      _fixture: {
        source: 'api.themoviedb.org',
        request: url,
        status: response.status,
        recorded: new Date().toISOString().slice(0, 10),
        note: 'réduite, voir README.md',
      },
      ...reduceTmdb((await response.json()) as Json),
    };
    writeFileSync(join(folder, request.file), `${JSON.stringify(fixture, null, 2)}\n`);
    console.log(`${response.status} ${request.file}`);
  }
};

const RECORDERS: Readonly<Record<string, (folder: string, userAgent: string) => Promise<void>>> = {
  mangadex: recordMangaDex,
  jikan: recordJikan,
  tmdb: recordTmdb,
};

const main = async (): Promise<void> => {
  if (process.env.CI !== undefined || process.env.APP_ENV === 'ci') {
    throw new Error('record-fixtures calls real sources: local runs only, never in CI');
  }
  const source = process.argv[2];
  const record = source === undefined ? undefined : RECORDERS[source];
  if (source === undefined || record === undefined) {
    throw new Error(`usage: record-fixtures <${Object.keys(RECORDERS).join('|')}>`);
  }
  const userAgent = process.env.MANGADEX_USER_AGENT;
  if (userAgent === undefined || userAgent === '') {
    // Sent to every source the script calls: it identifies the developer's local runs.
    throw new Error('MANGADEX_USER_AGENT is required (root .env)');
  }
  const folder = fileURLToPath(new URL(`../test/fixtures/${source}/`, import.meta.url));
  mkdirSync(folder, { recursive: true });
  await record(folder, userAgent);
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
