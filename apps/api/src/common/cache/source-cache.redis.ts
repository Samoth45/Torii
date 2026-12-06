// Source cache on Upstash (specs 4.5). A read is one MGET whatever the number of keys (D-44); the
// lock is never deleted, its TTL releases it. Redis errors are reported and read as a miss.
import type { Redis } from '@upstash/redis';

import type { ErrorReporter } from '../observability/error-reporter.js';
import type { CacheKey, CacheLookup, SourceCache } from './source-cache.js';

const LOCK_SECONDS = 10;

interface StoredEntry {
  readonly data: unknown;
  readonly fetchedAt: number;
}

const isStoredEntry = (value: unknown): value is StoredEntry =>
  typeof value === 'object' &&
  value !== null &&
  'data' in value &&
  'fetchedAt' in value &&
  typeof value.fetchedAt === 'number';

export class RedisSourceCache implements SourceCache {
  constructor(
    private readonly redis: Redis,
    private readonly redisPrefix: string,
    private readonly reporter: ErrorReporter,
    private readonly now: () => number = Date.now,
  ) {}

  /** `cache:{source}:{resource}:{id}[:{params}]`, after the environment prefix. */
  private static entryOf(key: CacheKey): string {
    const base = `cache:${key.source}:${key.resource}:${key.id}`;
    return key.params === undefined ? base : `${base}:${key.params}`;
  }

  keyOf(key: CacheKey): string {
    return `${this.redisPrefix}:${RedisSourceCache.entryOf(key)}`;
  }

  lockOf(key: CacheKey): string {
    return `${this.redisPrefix}:lock:${RedisSourceCache.entryOf(key)}`;
  }

  async readMany<T>(keys: readonly CacheKey[]): Promise<CacheLookup<T>[]> {
    if (keys.length === 0) return [];
    let values: unknown[];
    try {
      values = await this.redis.mget<unknown[]>(...keys.map((key) => this.keyOf(key)));
    } catch (error) {
      this.reporter.cacheUnavailable('source-cache-read', error);
      return keys.map(() => ({ state: 'absent' }));
    }
    const now = this.now();
    return keys.map((key, index): CacheLookup<T> => {
      const value = values[index];
      if (!isStoredEntry(value)) return { state: 'absent' };
      const ageSeconds = (now - value.fetchedAt) / 1_000;
      if (ageSeconds >= key.durations.servableSeconds) return { state: 'absent' };
      const state = ageSeconds < key.durations.freshSeconds ? 'fresh' : 'stale';
      return { state, data: value.data as T, fetchedAt: value.fetchedAt };
    });
  }

  async write<T>(key: CacheKey, data: T): Promise<void> {
    const entry: StoredEntry = { data, fetchedAt: this.now() };
    try {
      await this.redis.set(this.keyOf(key), entry, { ex: key.durations.servableSeconds });
    } catch (error) {
      this.reporter.cacheUnavailable('source-cache-write', error);
    }
  }

  async acquireLock(key: CacheKey): Promise<boolean> {
    try {
      const reply = await this.redis.set(this.lockOf(key), 1, {
        nx: true,
        ex: LOCK_SECONDS,
      });
      return reply === 'OK';
    } catch (error) {
      this.reporter.cacheUnavailable('source-cache-lock', error);
      return true;
    }
  }
}
