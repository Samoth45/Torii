// Fake API of the end-to-end tests (T-309): serves `e2e/fixtures/catalog.json` on the routes the
// pages read, with a fixed latency. It measures the front, not the API: the real API in
// SOURCES_MODE=fixtures comes with T-513. Every answer is checked against the Zod schemas of
// @torii/shared at start: a fixture out of shape stops the server, and so fails the tests.
// Like the API, it refuses a request without `x-proxy-secret` (D-02, D-53).
// Run by Playwright (`webServer`) with Node's type stripping: `node e2e/fake-api/server.ts`.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

import { previousSeason, seasonAt } from '@torii/domain';
import {
  SEARCH_PAGE_SIZE,
  animeDetailsSchema,
  animeEnrichmentSchema,
  animeRankingQuerySchema,
  animeRankingResponseSchema,
  animeSeasonResponseSchema,
  availabilityCountrySchema,
  catalogSearchQuerySchema,
  interfaceLocaleSchema,
  mangaAuthorQuerySchema,
  mangaAuthorResponseSchema,
  mangaDetailsSchema,
  mangaRankingResponseSchema,
  popularQuerySchema,
  popularResponseSchema,
  studioQuerySchema,
  studioResponseSchema,
  tagGroupSchema,
  tagSourceSchema,
  workSummarySchema,
} from '@torii/shared';
import type {
  AnimeDetails,
  AnimeEnrichment,
  CatalogSearchQuery,
  CatalogSearchResponse,
  MangaDetails,
  TagGroup,
  TagSource,
  WorkSummary,
} from '@torii/shared';

/** Fixed latency of every answer (ms): a warm API call on Vercel, with margin. */
const LATENCY_MS = 150;
const PORT = Number(process.env['FAKE_API_PORT'] ?? 4000);
const PROXY_SECRET = process.env['PROXY_SECRET'];

type Entry = { details: AnimeDetails; enrichment: AnimeEnrichment };

const raw = JSON.parse(
  readFileSync(new URL('../fixtures/catalog.json', import.meta.url), 'utf8'),
) as {
  anime: Record<string, { details: unknown; enrichment: unknown }>;
  manga: Record<string, unknown>;
  tags: Record<string, unknown[]>;
};

const anime = new Map<string, Entry>(
  Object.entries(raw.anime).map(([id, entry]) => {
    const details = animeDetailsSchema.parse(entry.details);
    if (details.id !== id) throw new Error(`fixture ${id}: details.id is ${details.id}`);
    return [id, { details, enrichment: animeEnrichmentSchema.parse(entry.enrichment) }];
  }),
);

const manga = new Map<string, MangaDetails>(
  Object.entries(raw.manga).map(([mangadexId, entry]) => {
    const details = mangaDetailsSchema.parse(entry);
    if (details.mangadexId !== mangadexId) {
      throw new Error(`fixture ${mangadexId}: mangadexId is ${details.mangadexId}`);
    }
    return [mangadexId, details];
  }),
);

/** `GET /tags` per source (T-313): groups in the order of the menus. */
const tags = new Map<TagSource, TagGroup[]>(
  Object.entries(raw.tags).map(([source, groups]) => [
    tagSourceSchema.parse(source),
    groups.map((group) => tagGroupSchema.parse(group)),
  ]),
);

/** A search with this query finds MangaDex down: degraded manga block (4.3, NFR-RES-01). */
const MANGA_DOWN_QUERY = 'mangadex en panne';

const summaries = {
  anime: [...anime.values()]
    .map((entry) => entry.details)
    .filter((details) => details.state === 'active' && details.contentRating !== 'erotica')
    .map((details) => workSummarySchema.parse(details)),
  manga: [...manga.values()].map((details) => workSummarySchema.parse(details)),
};

const matchesTitle = (work: WorkSummary, q: string | undefined) =>
  q === undefined ||
  [work.defaultTitle, work.titles?.fr, work.titles?.en].some((title) =>
    title?.toLowerCase().includes(q.toLowerCase()),
  );

/**
 * The search of 4.3 on the fixtures, enough for the page: title, tag groups (OR inside a group,
 * AND between groups, exclusion of the whole group; manga by name), format, year, sort by title
 * or fixture order, 24 per page.
 */
const searchBlock = (type: 'anime' | 'manga', query: CatalogSearchQuery) => {
  const groups = tags.get(type === 'anime' ? 'anime_dataset' : 'mangadex') ?? [];
  const expand = (key: string): string[] => {
    const group = groups.find((candidate) => candidate.key === key);
    if (group?.excludeOnly === true) return [];
    return type === 'anime' && group !== undefined ? [key, ...group.tags] : [key];
  };
  const found = summaries[type].filter(
    (work) =>
      matchesTitle(work, query.q) &&
      query.genres.every((key) => {
        const accepted = expand(key);
        return accepted.length === 0 || work.tags.some((tag) => accepted.includes(tag));
      }) &&
      !query.exclude.some((key) =>
        work.tags.some((tag) =>
          [key, ...(groups.find((g) => g.key === key)?.tags ?? [])].includes(tag),
        ),
      ) &&
      (type === 'manga' || query.format === undefined || work.format === query.format) &&
      (query.year === undefined || work.year === query.year),
  );
  if (query.sort === 'title') found.sort((a, b) => a.defaultTitle.localeCompare(b.defaultTitle));
  const start = (query.page - 1) * SEARCH_PAGE_SIZE;
  return {
    results: found.slice(start, start + SEARCH_PAGE_SIZE),
    hasMore: found.length > start + SEARCH_PAGE_SIZE,
  };
};

const search = (query: CatalogSearchQuery): CatalogSearchResponse => ({
  page: query.page,
  anime: query.type === 'manga' ? null : searchBlock('anime', query),
  manga:
    query.type === 'anime'
      ? null
      : query.q === MANGA_DOWN_QUERY
        ? { results: [], hasMore: false, error: 'SOURCE_UNAVAILABLE' }
        : searchBlock('manga', query),
});

// Seasons, rankings and popular (T-312): invented works, enough to fill more than a page.
const invented = (index: number, title: string, overrides: Partial<WorkSummary> = {}) =>
  workSummarySchema.parse({
    id: `0190a8b2-7c3e-7f00-8000-${String(index).padStart(12, '0')}`,
    mediaType: 'anime',
    defaultTitle: title,
    format: 'tv',
    total: 12,
    year: 2020,
    tags: [],
    contentRating: 'safe',
    state: 'active',
    updatedAt: 0,
    ...overrides,
  });

/** The current season holds 30 TV series and 2 movies; any other one, the fixtures of that season. */
const seasonWorks = (year: number, season: string): WorkSummary[] => {
  const current = seasonAt(Date.now());
  if (year !== current.year || season !== current.season) {
    return summaries.anime.filter((work) => work.year === year && work.season === season);
  }
  return [
    ...Array.from({ length: 30 }, (_, index) =>
      invented(index + 1, `Season Series ${String(index + 1)}`, current),
    ),
    invented(41, 'Season Movie 1', { ...current, format: 'movie' }),
    invented(42, 'Season Movie 2', { ...current, format: 'movie' }),
  ];
};

/** 30 ranked works, the 5th and the 10th being movies. */
const ranked = Array.from({ length: 30 }, (_, index) => ({
  ...invented(index + 101, `Ranked Work ${String(index + 1)}`, {
    format: index === 4 || index === 9 ? 'movie' : 'tv',
  }),
  score: 9.1 - index / 100,
}));

const animeRanking = (query: ReturnType<typeof animeRankingQuerySchema.parse>) => {
  const found = ranked
    .filter(
      (work) =>
        (query.format === undefined || work.format === query.format) &&
        (query.year === undefined || work.year === query.year),
    )
    .map((work, index) => ({ ...work, rank: index + 1 }));
  const start = (query.page - 1) * SEARCH_PAGE_SIZE;
  return animeRankingResponseSchema.parse({
    source: 'anime_dataset',
    page: query.page,
    results: found.slice(start, start + SEARCH_PAGE_SIZE),
    hasMore: found.length > start + SEARCH_PAGE_SIZE,
  });
};

const rankedManga = [...manga.values()].map((details, index) => ({
  ...workSummarySchema.parse(details),
  rank: index + 1,
  ...(details.rating === undefined ? {} : { rating: details.rating }),
}));

const popular = (type: 'anime' | 'manga') => {
  const current = seasonAt(Date.now());
  return popularResponseSchema.parse(
    type === 'anime'
      ? {
          type,
          source: 'anime_dataset',
          seasons: [current, previousSeason(current)],
          results: animeRanking(animeRankingQuerySchema.parse({})).results,
        }
      : { type, source: 'mangadex', results: rankedManga },
  );
};

// Studio and author pages (T-321).
/** A studio with 30 invented works; another studio has the fixtures that name it. */
const BUSY_STUDIO = "l'ete d/visual 100%";
/** A studio whose works are all hidden (erotica): known, with an empty list. */
const EMPTY_STUDIO = 'red studio';

const studioPage = (slug: string, query: ReturnType<typeof studioQuerySchema.parse>) => {
  const entries = [...anime.values()].map((entry) => entry.details);
  const studio =
    slug === EMPTY_STUDIO
      ? { slug, name: 'Red Studio' }
      : entries.flatMap((details) => details.studios).find((known) => known.slug === slug);
  if (studio === undefined) return null;
  // The score order is the reverse of the year order.
  const found =
    slug === BUSY_STUDIO
      ? Array.from({ length: 30 }, (_, index) =>
          invented(index + 201, `Studio Work ${String(index + 1)}`, { year: 2025 - index }),
        )
      : entries
          .filter((details) => details.studios.some((known) => known.slug === slug))
          .map((details) => workSummarySchema.parse(details));
  if (query.sort === 'score') found.reverse();
  const start = (query.page - 1) * SEARCH_PAGE_SIZE;
  return studioResponseSchema.parse({
    studio,
    results: found.slice(start, start + SEARCH_PAGE_SIZE),
    page: query.page,
    hasMore: found.length > start + SEARCH_PAGE_SIZE,
  });
};

/** An author whose read finds MangaDex down (4.3): `503`. */
const AUTHOR_UNAVAILABLE = 'e3f4a5b6-c7d8-4e9f-8a0b-1c2d3e4f5a6c';

const authorPage = (id: string, page: number) => {
  const has = (people: MangaDetails['authors']) => people.some((person) => person.id === id);
  const works = [...manga.values()].filter((work) => has(work.authors) || has(work.artists));
  const author = works
    .flatMap((work) => [...work.authors, ...work.artists])
    .find((person) => person.id === id);
  if (author === undefined) return null;
  return mangaAuthorResponseSchema.parse({
    author,
    results: works.map((work) => ({
      ...work,
      roles: [...(has(work.authors) ? ['author'] : []), ...(has(work.artists) ? ['artist'] : [])],
    })),
    page,
    hasMore: false,
  });
};

/** Query parameters as the API reads them: a repeated parameter becomes a list. */
const paramsOf = (url: URL): Record<string, string | string[]> => {
  const params: Record<string, string | string[]> = {};
  for (const key of new Set(url.searchParams.keys())) {
    const values = url.searchParams.getAll(key);
    params[key] = values.length === 1 ? (values[0] ?? '') : values;
  }
  return params;
};

/** A manga whose read finds MangaDex down without a servable cache (4.3): `503`. */
const MANGA_UNAVAILABLE = 'e3f4a5b6-c7d8-4e9f-8a0b-1c2d3e4f5a6b';

/** The enrichment for the asked country: `country_required` without one (DISPO-02). */
const enrichmentFor = (enrichment: AnimeEnrichment, country: string | null): AnimeEnrichment => {
  if (enrichment.availabilityStatus !== 'listed' || enrichment.availability === null) {
    return enrichment;
  }
  if (country === null) {
    return { ...enrichment, availability: null, availabilityStatus: 'country_required' };
  }
  const link = enrichment.availability.link?.replace(/locale=[A-Z]{2}/, `locale=${country}`);
  return {
    ...enrichment,
    availability: { ...enrichment.availability, country, link: link ?? null },
  };
};

const ANIME = /^\/api\/anime\/([^/]+)(\/enrichment)?$/;
const SEASON = /^\/api\/anime\/seasons\/(\d{4})\/(winter|spring|summer|fall)$/;
const STUDIO = /^\/api\/studios\/([^/]+)$/;
const AUTHOR = /^\/api\/manga\/authors\/([^/]+)$/;
const MANGA = /^\/api\/manga\/([^/]+)$/;

const server = createServer((request, response) => {
  const send = (status: number, body: unknown) => {
    setTimeout(() => {
      response.writeHead(status, {
        'content-type': 'application/json',
        'cache-control': status === 200 ? 'public, s-maxage=300' : 'no-store',
      });
      response.end(JSON.stringify(body));
    }, LATENCY_MS);
  };
  if (PROXY_SECRET === undefined || request.headers['x-proxy-secret'] !== PROXY_SECRET) {
    send(403, { error: 'ORIGIN_REJECTED' });
    return;
  }
  const url = new URL(request.url ?? '/', 'http://fake-api');
  if (request.method === 'GET' && url.pathname === '/api/catalog/search') {
    const query = catalogSearchQuerySchema.safeParse(paramsOf(url));
    if (query.success) send(200, search(query.data));
    else send(400, { error: 'VALIDATION_FAILED' });
    return;
  }
  if (request.method === 'GET' && url.pathname === '/api/tags') {
    const source = tagSourceSchema.safeParse(url.searchParams.get('source'));
    if (source.success) send(200, { source: source.data, groups: tags.get(source.data) ?? [] });
    else send(400, { error: 'VALIDATION_FAILED' });
    return;
  }
  const seasonMatch = SEASON.exec(url.pathname);
  if (request.method === 'GET' && seasonMatch !== null) {
    const works = seasonWorks(Number(seasonMatch[1]), seasonMatch[2] ?? '');
    send(200, animeSeasonResponseSchema.parse(works));
    return;
  }
  if (request.method === 'GET' && url.pathname === '/api/anime/rankings') {
    const query = animeRankingQuerySchema.safeParse(paramsOf(url));
    if (query.success) send(200, animeRanking(query.data));
    else send(400, { error: 'VALIDATION_FAILED' });
    return;
  }
  if (request.method === 'GET' && url.pathname === '/api/manga/rankings') {
    const page = { source: 'mangadex', page: 1, results: rankedManga, hasMore: false };
    send(200, mangaRankingResponseSchema.parse(page));
    return;
  }
  if (request.method === 'GET' && url.pathname === '/api/popular') {
    const query = popularQuerySchema.safeParse(paramsOf(url));
    if (query.success) send(200, popular(query.data.type));
    else send(400, { error: 'VALIDATION_FAILED' });
    return;
  }
  const studioMatch = STUDIO.exec(url.pathname);
  if (request.method === 'GET' && studioMatch !== null) {
    const query = studioQuerySchema.safeParse(paramsOf(url));
    const page = query.success
      ? studioPage(decodeURIComponent(studioMatch[1] ?? ''), query.data)
      : undefined;
    if (page === undefined) send(400, { error: 'VALIDATION_FAILED' });
    else if (page === null) send(404, { error: 'STUDIO_NOT_FOUND' });
    else send(200, page);
    return;
  }
  const authorMatch = AUTHOR.exec(url.pathname);
  if (request.method === 'GET' && authorMatch !== null) {
    const id = authorMatch[1] ?? '';
    const query = mangaAuthorQuerySchema.safeParse(paramsOf(url));
    const page = query.success ? authorPage(id, query.data.page) : undefined;
    if (id === AUTHOR_UNAVAILABLE) send(503, { error: 'SOURCE_UNAVAILABLE' });
    else if (page === undefined) send(400, { error: 'VALIDATION_FAILED' });
    else if (page === null) send(404, { error: 'AUTHOR_NOT_FOUND' });
    else send(200, page);
    return;
  }
  const mangaMatch = MANGA.exec(url.pathname);
  if (request.method === 'GET' && mangaMatch !== null) {
    const mangadexId = mangaMatch[1] ?? '';
    const details = manga.get(mangadexId);
    if (mangadexId === MANGA_UNAVAILABLE) send(503, { error: 'SOURCE_UNAVAILABLE' });
    else if (details === undefined) send(404, { error: 'WORK_NOT_FOUND' });
    else send(200, details);
    return;
  }
  const match = ANIME.exec(url.pathname);
  const entry = match === null ? undefined : anime.get(match[1] ?? '');
  if (request.method !== 'GET' || match === null) {
    send(404, { error: 'NOT_FOUND' });
  } else if (entry === undefined) {
    send(404, { error: 'WORK_NOT_FOUND' });
  } else if (match[2] === undefined) {
    send(200, entry.details);
  } else {
    const locale = interfaceLocaleSchema.safeParse(url.searchParams.get('locale'));
    const country = url.searchParams.get('country');
    const parsedCountry = country === null ? null : availabilityCountrySchema.safeParse(country);
    if (!locale.success || parsedCountry?.success === false) {
      send(400, { error: 'VALIDATION_FAILED' });
      return;
    }
    send(200, enrichmentFor(entry.enrichment, parsedCountry?.data ?? null));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  process.stdout.write(
    `fake API on http://127.0.0.1:${String(PORT)} (${String(anime.size)} anime, ${String(manga.size)} manga)\n`,
  );
});
