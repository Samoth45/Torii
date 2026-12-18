// Fake API of the end-to-end tests (T-309): serves `e2e/fixtures/catalog.json` on the routes the
// pages read, with a fixed latency. It measures the front, not the API: the real API in
// SOURCES_MODE=fixtures comes with T-513. Every answer is checked against the Zod schemas of
// @torii/shared at start: a fixture out of shape stops the server, and so fails the tests.
// Like the API, it refuses a request without `x-proxy-secret` (D-02, D-53).
// Run by Playwright (`webServer`) with Node's type stripping: `node e2e/fake-api/server.ts`.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

import {
  animeDetailsSchema,
  animeEnrichmentSchema,
  availabilityCountrySchema,
  interfaceLocaleSchema,
  mangaDetailsSchema,
} from '@torii/shared';
import type { AnimeDetails, AnimeEnrichment, MangaDetails } from '@torii/shared';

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
