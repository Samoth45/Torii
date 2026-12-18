// Catalog reads of the Server Components (D-53): the Next.js server calls the API origin directly,
// as proxy.ts does, never itself through `/api/*`. Each call carries `x-proxy-secret` (D-02), and on
// staging and previews `x-vercel-protection-bypass` (D-28). Public and anonymous reads: no visitor
// cookie or header goes out, and no `x-client-ip` either (catalog reads are not rate limited per
// visitor, 4.4). Answers are revalidated like the API's `Cache-Control` (300 s), with a short timeout.
// Expected failures are values: unknown work → WORK_NOT_FOUND, API down or answer of the wrong
// shape → INTERNAL_ERROR (the page shows its error state, UI-11).
import 'server-only';

import {
  animeDetailsSchema,
  err,
  mangaDetailsSchema,
  mangadexIdSchema,
  ok,
  workIdSchema,
} from '@torii/shared';
import type { AnimeDetails, MangaDetails, Result } from '@torii/shared';
import type { z } from 'zod';

import { serverEnv } from '../../config/env';
import type { ServerEnv } from '../../config/env';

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

/** One details read: 404 is an unknown work, anything else than a 200 of the right shape fails. */
const readDetails = async <T>(path: string, schema: z.ZodType<T>): Promise<DetailsResult<T>> => {
  const env = serverEnv();
  let response: Response;
  try {
    response = await fetch(new URL(path, env.API_ORIGIN), {
      headers: catalogApiHeaders(env),
      next: { revalidate: CATALOG_REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS),
    });
  } catch {
    return err('INTERNAL_ERROR');
  }
  if (response.status === 404) return err('WORK_NOT_FOUND');
  if (!response.ok) return err('INTERNAL_ERROR');
  const details = schema.safeParse(await response.json().catch(() => null));
  return details.success ? ok(details.data) : err('INTERNAL_ERROR');
};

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
