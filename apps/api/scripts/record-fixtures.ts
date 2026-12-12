// Records real source responses as test fixtures (NFR-MAINT-02, T-305), into
// `apps/api/test/fixtures/<source>/`. LOCAL ONLY: it calls the real source, which tests and CI
// never do. Run on purpose: `pnpm --filter @torii/api record-fixtures mangadex`.
//
// Same reduction as V-07 (fixtures README): lists keep 3 works (`total`, `limit` and `offset`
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

const RECORDERS: Readonly<Record<string, (folder: string, userAgent: string) => Promise<void>>> = {
  mangadex: recordMangaDex,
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
