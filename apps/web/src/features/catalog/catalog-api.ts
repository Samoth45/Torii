// Catalog reads of the Server Components (D-53): the Next.js server calls the API origin directly,
// as proxy.ts does, never itself through `/api/*`. Each call carries `x-proxy-secret` (D-02), and on
// staging and previews `x-vercel-protection-bypass` (D-28). Public and anonymous reads: no visitor
// cookie or header goes out, and no `x-client-ip` either (catalog reads are not rate limited per
// visitor, 4.4). Answers are revalidated like the API's `Cache-Control` (300 s), with a short timeout.
// Expected failures are values: unknown work → WORK_NOT_FOUND, API down or answer of the wrong
// shape → INTERNAL_ERROR (the page shows its error state, UI-11).
import 'server-only';

import type { AnimeSeason } from '@torii/domain';
import {
  animeDetailsSchema,
  animeRankingResponseSchema,
  animeSeasonResponseSchema,
  catalogSearchResponseSchema,
  err,
  mangaAuthorResponseSchema,
  mangaDetailsSchema,
  mangaRankingResponseSchema,
  mangadexIdSchema,
  ok,
  popularAnimeSchema,
  popularMangaSchema,
  studioResponseSchema,
  tagListResponseSchema,
  workIdSchema,
} from '@torii/shared';
import type {
  AnimeDetails,
  AnimeRankingResponse,
  AuthorSort,
  CatalogSearchResponse,
  MangaAuthorResponse,
  MangaDetails,
  MangaRankingResponse,
  PopularAnime,
  PopularManga,
  Result,
  StudioResponse,
  StudioSort,
  TagGroup,
  TagSource,
  WorkSummary,
} from '@torii/shared';
import type { z } from 'zod';

import { serverEnv } from '../../config/env';
import type { ServerEnv } from '../../config/env';
import { searchApiPath } from '../discover/discover-params';
import type { DiscoverState } from '../discover/discover-params';
import { animeRankingApiPath, mangaRankingApiPath } from '../discover/ranking-params';
import type { AnimeRankingState } from '../discover/ranking-params';
import { authorApiPath, studioApiPath, studioSlugOf } from './creator-params';

/** `s-maxage` of the API's public answers (4.3, `PUBLIC_CACHE_CONTROL`). */
export const CATALOG_REVALIDATE_SECONDS = 300;
/** Past it the page shows its error state rather than hanging (NFR-PERF-02). */
export const CATALOG_TIMEOUT_MS = 4000;

/** Headers of a server read: the proxy secret, the protection bypass where set, nothing else. */
export const catalogApiHeaders = (env: ServerEnv): Headers => {
  const headers = new Headers({ accept: 'application/json', 'x-proxy-secret': env.PROXY_SECRET });
  if (env.VERCEL_PROTECTION_BYPASS !== undefined) {
    headers.set('x-vercel-protection-bypass', env.VERCEL_PROTECTION_BYPASS);
  }
  return headers;
};

export type DetailsResult<T> = Result<T, 'WORK_NOT_FOUND' | 'INTERNAL_ERROR'>;
export type AnimeDetailsResult = DetailsResult<AnimeDetails>;
export type MangaDetailsResult = DetailsResult<MangaDetails>;

type ReadResult<T> = Result<T, 'NOT_FOUND' | 'INTERNAL_ERROR'>;

/**
 * One read: 404 is `NOT_FOUND`, anything else than a 200 of the right shape fails. Revalidated like
 * the API's `Cache-Control`, or never cached (`fresh`) when the API may answer `no-store`.
 */
const read = async <T>(
  path: string,
  schema: z.ZodType<T>,
  options: { readonly fresh?: boolean } = {},
): Promise<ReadResult<T>> => {
  const env = serverEnv();
  let response: Response;
  try {
    response = await fetch(new URL(path, env.API_ORIGIN), {
      headers: catalogApiHeaders(env),
      ...(options.fresh === true
        ? { cache: 'no-store' as const }
        : { next: { revalidate: CATALOG_REVALIDATE_SECONDS } }),
      signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS),
    });
  } catch {
    return err('INTERNAL_ERROR');
  }
  if (response.status === 404) return err('NOT_FOUND');
  if (!response.ok) return err('INTERNAL_ERROR');
  const body = schema.safeParse(await response.json().catch(() => null));
  return body.success ? ok(body.data) : err('INTERNAL_ERROR');
};

const readDetails = async <T>(path: string, schema: z.ZodType<T>): Promise<DetailsResult<T>> => {
  const details = await read(path, schema);
  if (details.ok) return details;
  return err(details.error === 'NOT_FOUND' ? 'WORK_NOT_FOUND' : 'INTERNAL_ERROR');
};

/**
 * `GET /api/catalog/search` (4.3) for the state of the Discover page. Never cached by Next: an
 * answer with MangaDex down is `no-store` (the CDN of the API caches the others). No `erotica`
 * until the preference (T-406).
 */
export const searchCatalog = async (
  state: DiscoverState,
): Promise<Result<CatalogSearchResponse, 'INTERNAL_ERROR'>> => {
  const result = await read(searchApiPath(state), catalogSearchResponseSchema, { fresh: true });
  return result.ok ? result : err('INTERNAL_ERROR');
};

/**
 * `GET /api/tags` (4.3, T-313): the tag groups of a source, for the menus and the tag labels of the
 * work pages. A failure is an error the page skips (raw tags), never an error page.
 */
export const getTagGroups = async (
  source: TagSource,
): Promise<Result<TagGroup[], 'INTERNAL_ERROR'>> => {
  const result = await read(`/api/tags?source=${source}`, tagListResponseSchema);
  return result.ok ? ok(result.value.groups) : err('INTERNAL_ERROR');
};

/** A read whose every failure shows the error state of its page or block (UI-11). */
const readList = async <T>(
  path: string,
  schema: z.ZodType<T>,
): Promise<Result<T, 'INTERNAL_ERROR'>> => {
  const result = await read(path, schema);
  return result.ok ? result : err('INTERNAL_ERROR');
};

// Seasons, rankings and popular (4.3, T-312). No `erotica` until the preference (T-406).

/** `GET /api/anime/seasons/:year/:season`: the whole season (DISC-03). */
export const getAnimeSeason = ({
  year,
  season,
}: AnimeSeason): Promise<Result<WorkSummary[], 'INTERNAL_ERROR'>> =>
  readList(`/api/anime/seasons/${String(year)}/${season}`, animeSeasonResponseSchema);

/** `GET /api/anime/rankings`: the first page for the filters of the URL (DISC-04). */
export const getAnimeRanking = (
  state: AnimeRankingState,
): Promise<Result<AnimeRankingResponse, 'INTERNAL_ERROR'>> =>
  readList(animeRankingApiPath(state), animeRankingResponseSchema);

/** `GET /api/manga/rankings`, first page (DISC-05). MangaDex down is an error. */
export const getMangaRanking = (): Promise<Result<MangaRankingResponse, 'INTERNAL_ERROR'>> =>
  readList(mangaRankingApiPath(), mangaRankingResponseSchema);

/** `GET /api/popular` per media type (DISC-06): one may fail without the other. */
export const getPopularAnime = (): Promise<Result<PopularAnime, 'INTERNAL_ERROR'>> =>
  readList('/api/popular?type=anime', popularAnimeSchema);
export const getPopularManga = (): Promise<Result<PopularManga, 'INTERNAL_ERROR'>> =>
  readList('/api/popular?type=manga', popularMangaSchema);

/** `GET /api/anime/:id` (4.3). An id that is not a UUID is unknown, without a call. */
export const getAnimeDetails = async (id: string): Promise<AnimeDetailsResult> => {
  if (!workIdSchema.safeParse(id).success) return err('WORK_NOT_FOUND');
  return readDetails(`/api/anime/${id}`, animeDetailsSchema);
};

/**
 * `GET /api/manga/:mangadexId` (4.3, T-306). An id that is not a UUID is unknown, without a call.
 * MangaDex down without a servable cache (`503 SOURCE_UNAVAILABLE`) shows the error state.
 * No `erotica`: the preference arrives with T-406, an erotic work answers 404 until then.
 */
export const getMangaDetails = async (mangadexId: string): Promise<MangaDetailsResult> => {
  if (!mangadexIdSchema.safeParse(mangadexId).success) return err('WORK_NOT_FOUND');
  return readDetails(`/api/manga/${mangadexId}`, mangaDetailsSchema);
};

/** `GET /api/studios/:slug`, first page (4.3, T-321). `param`: the page parameter, encoded. */
export const getStudio = async (
  param: string,
  sort: StudioSort,
): Promise<Result<StudioResponse, 'STUDIO_NOT_FOUND' | 'INTERNAL_ERROR'>> => {
  const slug = studioSlugOf(param);
  if (slug === null) return err('STUDIO_NOT_FOUND');
  const studio = await read(studioApiPath(slug, sort), studioResponseSchema);
  if (studio.ok) return studio;
  return err(studio.error === 'NOT_FOUND' ? 'STUDIO_NOT_FOUND' : 'INTERNAL_ERROR');
};

/**
 * `GET /api/manga/authors/:mangadexAuthorId`, first page (4.3, T-306). An id that is not a UUID is
 * unknown, without a call. MangaDex down (`503`) shows the error state.
 */
export const getAuthor = async (
  id: string,
  sort: AuthorSort,
): Promise<Result<MangaAuthorResponse, 'AUTHOR_NOT_FOUND' | 'INTERNAL_ERROR'>> => {
  if (!mangadexIdSchema.safeParse(id).success) return err('AUTHOR_NOT_FOUND');
  const author = await read(authorApiPath(id, sort), mangaAuthorResponseSchema);
  if (author.ok) return author;
  return err(author.error === 'NOT_FOUND' ? 'AUTHOR_NOT_FOUND' : 'INTERNAL_ERROR');
};
