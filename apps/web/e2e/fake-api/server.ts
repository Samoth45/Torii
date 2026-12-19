// Fake API of the end-to-end tests (T-309): serves `e2e/fixtures/catalog.json` on the routes the
// pages read, with a fixed latency. It measures the front, not the API: the real API in
// SOURCES_MODE=fixtures comes with T-513. Every answer is checked against the Zod schemas of
// @torii/shared at start: a fixture out of shape stops the server, and so fails the tests.
// Like the API, it refuses a request without `x-proxy-secret` (D-02, D-53).
// Run by Playwright (`webServer`) with Node's type stripping: `node e2e/fake-api/server.ts`.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

import {
  SEARCH_PAGE_SIZE,
  animeDetailsSchema,
  animeEnrichmentSchema,
  availabilityCountrySchema,
  catalogSearchQuerySchema,
  interfaceLocaleSchema,
  mangaDetailsSchema,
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
