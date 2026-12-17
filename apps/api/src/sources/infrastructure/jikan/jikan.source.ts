// Jikan v4 adapter of the AnimeEnrichmentSource port, on the instance of `JIKAN_BASE_URL` (Tenrai
// API, ADR-029, specs 4.4, 4.5, 6.3, V-08). One anime with an empty cache costs 3 calls: `/full`
// (relations included), `/characters`, `/staff`. The 3 cache keys are read in one MGET (D-44).
// Every call: pause key checked, shared outbound token taken (2 per second, SRC-06), `Accept` only
// sent. A 429 pauses the source for its `Retry-After` (60 s at least).
import { err, ok } from '@torii/shared';
import type { Result } from '@torii/shared';

import { CACHE_DURATIONS, readThrough } from '../../../common/cache/source-cache.js';
import type { CacheKey, CacheLookup, SourceCache } from '../../../common/cache/source-cache.js';
import type { ErrorReporter } from '../../../common/observability/error-reporter.js';
import type { OutboundTokens } from '../../../common/rate-limit/outbound-tokens.js';
import { jikanPauseSeconds } from '../../../common/rate-limit/source-pause.js';
import type { SourcePause } from '../../../common/rate-limit/source-pause.js';
import type {
  AnimeEnrichmentError,
  AnimeEnrichmentParts,
  AnimeEnrichmentSource,
} from '../../application/ports/anime-enrichment-source.js';
import type { HttpGet, HttpReply } from '../http/http-get.js';
import { parseCharacters, parseFull, parseStaff } from './jikan-parse.js';

/** The instance of ADR-029; also the host of the recorded fixtures. */
export const TENRAI_BASE_URL = 'https://api.tenrai.org/v1';

type Reply = { readonly found: true; readonly json: unknown } | { readonly found: false };

export interface JikanSourceDependencies {
  readonly http: HttpGet;
  readonly tokens: OutboundTokens;
  readonly pause: SourcePause;
  readonly cache: SourceCache;
  readonly reporter: Pick<ErrorReporter, 'sourceError' | 'sourcePaused'>;
  /** `JIKAN_BASE_URL`, without a trailing slash. */
  readonly baseUrl: string;
  readonly now?: () => number;
}

export class JikanAnimeEnrichmentSource implements AnimeEnrichmentSource {
  readonly enabled = true;
  private readonly baseUrl: string;

  constructor(private readonly deps: JikanSourceDependencies) {
    this.baseUrl = deps.baseUrl.replace(/\/+$/, '');
  }

  async enrichment(malId: number): Promise<AnimeEnrichmentParts> {
    if (!Number.isSafeInteger(malId) || malId <= 0) {
      return { anime: ok(null), characters: ok(null), staff: ok(null) };
    }
    const keys = {
      anime: this.key('anime', malId),
      characters: this.key('characters', malId),
      staff: this.key('staff', malId),
    };
    const [anime, characters, staff] = await this.deps.cache.readMany<unknown>([
      keys.anime,
      keys.characters,
      keys.staff,
    ]);
    const [animePart, charactersPart, staffPart] = await Promise.all([
      this.part(keys.anime, anime, `/anime/${malId}/full`, parseFull),
      this.part(keys.characters, characters, `/anime/${malId}/characters`, parseCharacters),
      this.part(keys.staff, staff, `/anime/${malId}/staff`, parseStaff),
    ]);
    return { anime: animePart, characters: charactersPart, staff: staffPart };
  }

  private key(resource: string, malId: number): CacheKey {
    return { source: 'jikan', resource, id: String(malId), durations: CACHE_DURATIONS.jikan };
  }

  /** A part read through the cache; a 404 or a body of the wrong shape is cached as absent. */
  private part<T>(
    key: CacheKey,
    cached: CacheLookup<unknown> | undefined,
    path: string,
    parse: (json: unknown) => T | null,
  ): Promise<Result<T | null, AnimeEnrichmentError>> {
    return readThrough(
      this.deps.cache,
      key,
      async (): Promise<Result<T | null, AnimeEnrichmentError>> => {
        const reply = await this.call(path);
        if ('error' in reply) return reply;
        return ok(reply.value.found ? parse(reply.value.json) : null);
      },
      cached === undefined ? {} : { cached },
    );
  }

  /**
   * One GET to the instance: paused source or no token → SOURCE_UNAVAILABLE without calling; 404
   * (`ResourceNotFoundException`) → absent; 429 → paused for `Retry-After`, 60 s at least; any
   * other failure is reported and answers SOURCE_UNAVAILABLE.
   */
  private async call(path: string): Promise<Result<Reply, AnimeEnrichmentError>> {
    const endpoint = `jikan ${path.replace(/\/\d+(?=\/|$)/g, '/{id}')}`;
    if (await this.deps.pause.isPaused('jikan')) return err('SOURCE_UNAVAILABLE');
    if (!(await this.deps.tokens.acquire('jikan'))) return err('SOURCE_UNAVAILABLE');
    let reply: HttpReply;
    try {
      reply = await this.deps.http(`${this.baseUrl}${path}`, { Accept: 'application/json' });
    } catch (error) {
      await this.report(endpoint, 503, error);
      return err('SOURCE_UNAVAILABLE');
    }
    if (reply.status === 429) {
      const seconds = jikanPauseSeconds(reply.retryAfter, (this.deps.now ?? Date.now)());
      await this.deps.pause.pause('jikan', seconds);
      this.deps.reporter.sourcePaused('jikan', 429, seconds);
      return err('SOURCE_UNAVAILABLE');
    }
    if (reply.status === 404) return ok({ found: false });
    if (reply.status !== 200) {
      await this.report(endpoint, reply.status, new Error(`HTTP ${reply.status}`));
      return err('SOURCE_UNAVAILABLE');
    }
    try {
      return ok({ found: true, json: JSON.parse(reply.body) as unknown });
    } catch (error) {
      await this.report(endpoint, reply.status, error);
      return err('SOURCE_UNAVAILABLE');
    }
  }

  private report(endpoint: string, httpStatus: number, error: unknown): Promise<void> {
    return this.deps.reporter.sourceError({
      source: 'jikan',
      code: 'SOURCE_UNAVAILABLE',
      route: endpoint,
      httpStatus,
      error,
    });
  }
}
