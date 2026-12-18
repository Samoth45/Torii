// TMDB v3 adapter of the TmdbSource port (ADR-015, specs 4.4, 4.5, V-03, V-09). Every call: pause
// key checked, shared outbound token taken (20 per second, SRC-06), API read access token sent as a
// Bearer header, never in the URL. A 429 pauses the source for its `Retry-After` (10 s at least).
// Durations (ADR-015): platforms 24 h fresh, 7 d servable, one key per country; titles and seasons
// 7 d fresh, 90 d servable. Searches are not cached here: the match keeps their outcome (D-41).
import { err, ok } from '@torii/shared';
import type { Result } from '@torii/shared';

import { CACHE_DURATIONS, readThrough } from '../../../common/cache/source-cache.js';
import type { CacheKey, SourceCache } from '../../../common/cache/source-cache.js';
import type { ErrorReporter } from '../../../common/observability/error-reporter.js';
import type { OutboundTokens } from '../../../common/rate-limit/outbound-tokens.js';
import { tmdbPauseSeconds } from '../../../common/rate-limit/source-pause.js';
import type { SourcePause } from '../../../common/rate-limit/source-pause.js';
import type {
  TmdbCandidate,
  TmdbError,
  TmdbKind,
  TmdbProviders,
  TmdbSeason,
  TmdbSource,
  TmdbTitle,
} from '../../application/ports/tmdb-source.js';
import type { HttpGet, HttpReply } from '../http/http-get.js';
import { parseCandidates, parseProviders, parseSeasonOverview, parseTitle } from './tmdb-parse.js';

export const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

type Reply = { readonly found: true; readonly json: unknown } | { readonly found: false };

export interface TmdbSourceDependencies {
  readonly http: HttpGet;
  readonly tokens: OutboundTokens;
  readonly pause: SourcePause;
  readonly cache: SourceCache;
  readonly reporter: Pick<ErrorReporter, 'sourceError' | 'sourcePaused'>;
  /** `TMDB_API_TOKEN`, the API read access token (V-09 § 3.6). */
  readonly token: string;
  readonly now?: () => number;
}

export class TmdbHttpSource implements TmdbSource {
  readonly enabled = true;

  constructor(private readonly deps: TmdbSourceDependencies) {}

  title(kind: TmdbKind, id: number): Promise<Result<TmdbTitle | null, TmdbError>> {
    if (!validId(id)) return Promise.resolve(ok(null));
    return this.cached(
      { resource: kind, id: String(id), params: 'fr-FR', durations: CACHE_DURATIONS.tmdbDetails },
      `/${kind}/${id}?language=fr-FR`,
      parseTitle,
    );
  }

  async season(tvId: number, number: number): Promise<Result<TmdbSeason | null, TmdbError>> {
    if (!validId(tvId) || !Number.isSafeInteger(number) || number < 0) return ok(null);
    const read = (language: 'fr-FR' | 'en-US') =>
      this.cached(
        {
          resource: 'season',
          id: `${tvId}:${number}`,
          params: language,
          durations: CACHE_DURATIONS.tmdbDetails,
        },
        `/tv/${tvId}/season/${number}?language=${language}`,
        (json) => ({ overview: parseSeasonOverview(json) }),
      );
    const [fr, en] = await Promise.all([read('fr-FR'), read('en-US')]);
    if ('error' in fr) return fr;
    if ('error' in en) return en;
    if (fr.value === null || en.value === null) return ok(null);
    const overview: { fr?: string; en?: string } = {};
    if (fr.value.overview !== null) overview.fr = fr.value.overview;
    if (en.value.overview !== null) overview.en = en.value.overview;
    return ok({ overview });
  }

  providers(
    target: { readonly kind: TmdbKind; readonly id: number; readonly season: number | null },
    country: string,
  ): Promise<Result<TmdbProviders | null, TmdbError>> {
    if (!validId(target.id)) return Promise.resolve(ok(null));
    const record =
      target.season === null
        ? `/${target.kind}/${target.id}`
        : `/tv/${target.id}/season/${target.season}`;
    return this.cached(
      {
        resource: 'providers',
        id: record.slice(1).replaceAll('/', ':'),
        params: country,
        durations: CACHE_DURATIONS.tmdbAvailability,
      },
      `${record}/watch/providers`,
      (json) => parseProviders(json, country),
    );
  }

  async search(
    kind: TmdbKind,
    query: string,
    year: number | null,
  ): Promise<Result<readonly TmdbCandidate[], TmdbError>> {
    const params = new URLSearchParams({ query });
    if (year !== null) {
      params.set(kind === 'tv' ? 'first_air_date_year' : 'primary_release_year', String(year));
    }
    const reply = await this.call(`/search/${kind}?${params.toString()}`);
    if ('error' in reply) return reply;
    return ok(reply.value.found ? parseCandidates(reply.value.json, kind) : []);
  }

  /** A read through the cache; a 404 or a body of the wrong shape is cached as absent. */
  private cached<T>(
    key: Omit<CacheKey, 'source'>,
    path: string,
    parse: (json: unknown) => T | null,
  ): Promise<Result<T | null, TmdbError>> {
    return readThrough(
      this.deps.cache,
      { source: 'tmdb', ...key },
      async (): Promise<Result<T | null, TmdbError>> => {
        const reply = await this.call(path);
        if ('error' in reply) return reply;
        return ok(reply.value.found ? parse(reply.value.json) : null);
      },
    );
  }

  /**
   * One GET to TMDB: paused source or no token → SOURCE_UNAVAILABLE without calling; 404 → absent;
   * 429 → paused for `Retry-After`, 10 s at least; any other failure is reported.
   */
  private async call(path: string): Promise<Result<Reply, TmdbError>> {
    const endpoint = `tmdb ${path.replace(/\?.*$/, '').replace(/\/\d+(?=\/|$)/g, '/{id}')}`;
    if (await this.deps.pause.isPaused('tmdb')) return err('SOURCE_UNAVAILABLE');
    if (!(await this.deps.tokens.acquire('tmdb'))) return err('SOURCE_UNAVAILABLE');
    let reply: HttpReply;
    try {
      reply = await this.deps.http(`${TMDB_BASE_URL}${path}`, {
        Accept: 'application/json',
        Authorization: `Bearer ${this.deps.token}`,
      });
    } catch (error) {
      await this.report(endpoint, 503, error);
      return err('SOURCE_UNAVAILABLE');
    }
    if (reply.status === 429) {
      const seconds = tmdbPauseSeconds(reply.retryAfter, (this.deps.now ?? Date.now)());
      await this.deps.pause.pause('tmdb', seconds);
      this.deps.reporter.sourcePaused('tmdb', 429, seconds);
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
      source: 'tmdb',
      code: 'SOURCE_UNAVAILABLE',
      route: endpoint,
      httpStatus,
      error,
    });
  }
}

const validId = (id: number): boolean => Number.isSafeInteger(id) && id > 0;
