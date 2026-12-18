// In-memory fakes of the ports the source adapters use (unit tests, no Redis): a source cache
// with its lock, outbound tokens, the pause keys and the error reporter.
import type { CacheKey, CacheLookup, SourceCache } from '../common/cache/source-cache.js';
import type { ErrorReporter, SourceErrorReport } from '../common/observability/error-reporter.js';
import type { OutboundSource, OutboundTokens } from '../common/rate-limit/outbound-tokens.js';
import type { SourcePause } from '../common/rate-limit/source-pause.js';
import type { HttpGet, HttpReply } from './infrastructure/http/http-get.js';
import {
  JikanAnimeEnrichmentSource,
  TENRAI_BASE_URL,
} from './infrastructure/jikan/jikan.source.js';
import type { JikanSourceDependencies } from './infrastructure/jikan/jikan.source.js';
import { MangaDexMangaSource } from './infrastructure/mangadex/mangadex.source.js';
import type { MangaDexSourceDependencies } from './infrastructure/mangadex/mangadex.source.js';
import { TmdbHttpSource } from './infrastructure/tmdb/tmdb.source.js';
import type { TmdbSourceDependencies } from './infrastructure/tmdb/tmdb.source.js';

const entryOf = (key: CacheKey): string =>
  [key.source, key.resource, key.id, key.params].filter((part) => part !== undefined).join(':');

/** Entries are fresh or stale as set; the lock is held until `releaseLocks()`. */
export class MemorySourceCache implements SourceCache {
  readonly entries = new Map<string, { data: unknown; stale: boolean }>();
  readonly locks = new Set<string>();

  readMany<T>(keys: readonly CacheKey[]): Promise<CacheLookup<T>[]> {
    return Promise.resolve(
      keys.map((key): CacheLookup<T> => {
        const entry = this.entries.get(entryOf(key));
        if (entry === undefined) return { state: 'absent' };
        return { state: entry.stale ? 'stale' : 'fresh', data: entry.data as T, fetchedAt: 0 };
      }),
    );
  }

  write<T>(key: CacheKey, data: T): Promise<void> {
    this.entries.set(entryOf(key), { data, stale: false });
    return Promise.resolve();
  }

  acquireLock(key: CacheKey): Promise<boolean> {
    const lock = entryOf(key);
    if (this.locks.has(lock)) return Promise.resolve(false);
    this.locks.add(lock);
    return Promise.resolve(true);
  }

  /** Every entry becomes stale, every lock expires: as after the fresh duration. */
  age(): void {
    for (const entry of this.entries.values()) entry.stale = true;
    this.locks.clear();
  }
}

/** Grants tokens unless `granting` is false; `gate` holds them until it resolves. */
export class FakeOutboundTokens implements OutboundTokens {
  granting = true;
  gate: Promise<void> = Promise.resolve();
  readonly requested: OutboundSource[] = [];

  async acquire(source: OutboundSource): Promise<boolean> {
    this.requested.push(source);
    await this.gate;
    return this.granting;
  }
}

export class FakeSourcePause implements SourcePause {
  readonly paused = new Map<OutboundSource, number>();

  isPaused(source: OutboundSource): Promise<boolean> {
    return Promise.resolve(this.paused.has(source));
  }

  pause(source: OutboundSource, seconds: number): Promise<void> {
    this.paused.set(source, seconds);
    return Promise.resolve();
  }
}

export class FakeReporter implements Pick<ErrorReporter, 'sourceError' | 'sourcePaused'> {
  readonly errors: SourceErrorReport[] = [];
  readonly pauses: { source: string; httpStatus: number; seconds: number }[] = [];

  sourceError(report: SourceErrorReport): Promise<void> {
    this.errors.push(report);
    return Promise.resolve();
  }

  sourcePaused(source: string, httpStatus: number, seconds: number): void {
    this.pauses.push({ source, httpStatus, seconds });
  }
}

/** Wraps a transport and records every URL it was asked for. */
export const recording = (http: HttpGet): { http: HttpGet; urls: string[] } => {
  const urls: string[] = [];
  return {
    urls,
    http: (url, headers) => {
      urls.push(url);
      return http(url, headers);
    },
  };
};

export const jsonReply = (status: number, body: unknown): HttpReply => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

export interface MangaDexTestRig {
  readonly source: MangaDexMangaSource;
  readonly urls: string[];
  readonly cache: MemorySourceCache;
  readonly tokens: FakeOutboundTokens;
  readonly pause: FakeSourcePause;
  readonly reporter: FakeReporter;
}

export const mangaDexTestRig = (
  http: HttpGet,
  overrides: Partial<MangaDexSourceDependencies> = {},
): MangaDexTestRig => {
  const recorded = recording(http);
  const cache = new MemorySourceCache();
  const tokens = new FakeOutboundTokens();
  const pause = new FakeSourcePause();
  const reporter = new FakeReporter();
  const source = new MangaDexMangaSource({
    http: recorded.http,
    tokens,
    pause,
    cache,
    reporter,
    userAgent: 'Torii-test/0.1',
    ...overrides,
  });
  return { source, urls: recorded.urls, cache, tokens, pause, reporter };
};

export interface JikanTestRig {
  readonly source: JikanAnimeEnrichmentSource;
  readonly urls: string[];
  readonly cache: MemorySourceCache;
  readonly tokens: FakeOutboundTokens;
  readonly pause: FakeSourcePause;
  readonly reporter: FakeReporter;
}

export const jikanTestRig = (
  http: HttpGet,
  overrides: Partial<JikanSourceDependencies> = {},
): JikanTestRig => {
  const recorded = recording(http);
  const cache = new MemorySourceCache();
  const tokens = new FakeOutboundTokens();
  const pause = new FakeSourcePause();
  const reporter = new FakeReporter();
  const source = new JikanAnimeEnrichmentSource({
    http: recorded.http,
    tokens,
    pause,
    cache,
    reporter,
    baseUrl: TENRAI_BASE_URL,
    ...overrides,
  });
  return { source, urls: recorded.urls, cache, tokens, pause, reporter };
};

export interface TmdbTestRig {
  readonly source: TmdbHttpSource;
  readonly urls: string[];
  readonly cache: MemorySourceCache;
  readonly tokens: FakeOutboundTokens;
  readonly pause: FakeSourcePause;
  readonly reporter: FakeReporter;
}

export const tmdbTestRig = (
  http: HttpGet,
  overrides: Partial<TmdbSourceDependencies> = {},
): TmdbTestRig => {
  const recorded = recording(http);
  const cache = new MemorySourceCache();
  const tokens = new FakeOutboundTokens();
  const pause = new FakeSourcePause();
  const reporter = new FakeReporter();
  const source = new TmdbHttpSource({
    http: recorded.http,
    tokens,
    pause,
    cache,
    reporter,
    token: 'test-token',
    ...overrides,
  });
  return { source, urls: recorded.urls, cache, tokens, pause, reporter };
};
