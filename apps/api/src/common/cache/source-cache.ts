// Port of the source cache (ADR-009, ADR-015, specs 4.5): cache-aside with two durations. Fresh:
// served as is. Stale but servable: served when the source fails (NFR-RES-02), refreshed
// otherwise. Absent: the source is called. One lock per key keeps close requests from all
// calling the source (anti-stampede). The cache holds public catalogue data only.
import { ok } from '@torii/shared';
import type { ErrorCode, Result } from '@torii/shared';

export type CacheSource = 'mangadex' | 'tmdb' | 'jikan';

export interface CacheDurations {
  readonly freshSeconds: number;
  /** TTL of the Redis key: after it, the entry is gone. */
  readonly servableSeconds: number;
}

const HOUR = 3_600;
const DAY = 24 * HOUR;

/** ADR-015. */
export const CACHE_DURATIONS = {
  mangadex: { freshSeconds: DAY, servableSeconds: 30 * DAY },
  /** The MangaDex tag list barely changes: read once a week (T-306, specs 4.3). */
  mangadexTags: { freshSeconds: 7 * DAY, servableSeconds: 30 * DAY },
  tmdbAvailability: { freshSeconds: DAY, servableSeconds: 7 * DAY },
  tmdbDetails: { freshSeconds: 7 * DAY, servableSeconds: 90 * DAY },
  /** A failed anime → TMDB search is not tried again for 7 days (T-308, D-41). */
  tmdbMatchFailure: { freshSeconds: 7 * DAY, servableSeconds: 7 * DAY },
  /** A match whose TMDB record is gone (404): no new call nor search for 24 h (T-308). */
  tmdbDeadLink: { freshSeconds: DAY, servableSeconds: DAY },
  /** Film found for a work attached to season 0 (T-308, V-03 § 6.2): kept 90 days, a miss 24 h. */
  tmdbMovieMatch: { freshSeconds: 90 * DAY, servableSeconds: 90 * DAY },
  tmdbMovieMiss: { freshSeconds: DAY, servableSeconds: DAY },
  jikan: { freshSeconds: 7 * DAY, servableSeconds: 30 * DAY },
} as const satisfies Record<string, CacheDurations>;

/** `{REDIS_PREFIX}:cache:{source}:{resource}:{id}[:{params}]` (specs 4.5). */
export interface CacheKey {
  readonly source: CacheSource;
  readonly resource: string;
  readonly id: string;
  readonly params?: string;
  readonly durations: CacheDurations;
}

export type CacheLookup<T> =
  | { readonly state: 'fresh' | 'stale'; readonly data: T; readonly fetchedAt: number }
  | { readonly state: 'absent' };

export interface SourceCache {
  /**
   * Reads every key of one response in a single MGET (D-44), in the order given. Never throws:
   * Redis down reads as absent (degraded mode, NFR-RES-01).
   */
  readMany<T>(keys: readonly CacheKey[]): Promise<CacheLookup<T>[]>;
  /** Stores `{ data, fetchedAt }` with the servable duration as TTL. Never throws. */
  write<T>(key: CacheKey, data: T): Promise<void>;
  /**
   * Takes the refresh lock of the key (`SET NX`, 10 s), released by its TTL only (D-44). True
   * when Redis is down: nothing else can hold it then.
   */
  acquireLock(key: CacheKey): Promise<boolean>;
}

export const SOURCE_CACHE = Symbol('SOURCE_CACHE');

export interface ReadThroughOptions {
  /** How long a request without the lock waits for the entry another one is fetching. */
  readonly lockWaitMs?: number;
  readonly pollMs?: number;
  readonly sleep?: (ms: number) => Promise<void>;
  /**
   * The entry, when the caller already read it with the other keys of the same response in one
   * MGET (D-44): it is not read again.
   */
  readonly cached?: CacheLookup<unknown>;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Cache-aside read of one key (specs 4.5). `fetch` calls the source (with its outbound token) and
 * answers `SOURCE_UNAVAILABLE` when the source fails or has no token: a stale entry is then served.
 */
export const readThrough = async <T, E extends ErrorCode>(
  cache: SourceCache,
  key: CacheKey,
  fetch: () => Promise<Result<T, E>>,
  options: ReadThroughOptions = {},
): Promise<Result<T, E>> => {
  const { lockWaitMs = 2_000, pollMs = 250, sleep = defaultSleep } = options;
  const cached =
    (options.cached as CacheLookup<T> | undefined) ?? (await cache.readMany<T>([key]))[0];
  if (cached?.state === 'fresh') return ok(cached.data);
  if (!(await cache.acquireLock(key))) {
    // Another request is refreshing: serve what is there, or wait for its result.
    if (cached?.state === 'stale') return ok(cached.data);
    for (let waited = 0; waited < lockWaitMs; waited += pollMs) {
      await sleep(pollMs);
      const [entry] = await cache.readMany<T>([key]);
      if (entry !== undefined && entry.state !== 'absent') return ok(entry.data);
    }
  }
  const fetched = await fetch();
  // `in` narrows even without strictNullChecks, as in the Vercel build (apps/api/CLAUDE.md).
  if ('error' in fetched) {
    if (fetched.error === 'SOURCE_UNAVAILABLE' && cached?.state === 'stale') return ok(cached.data);
    return fetched;
  }
  await cache.write(key, fetched.value);
  return fetched;
};
