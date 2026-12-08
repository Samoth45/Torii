import { err, ok } from '@torii/shared';
import type { Result } from '@torii/shared';
import { describe, expect, it } from 'vitest';

import { CACHE_DURATIONS, readThrough } from './source-cache.js';
import type { CacheKey, CacheLookup, SourceCache } from './source-cache.js';

const key: CacheKey = {
  source: 'mangadex',
  resource: 'manga',
  id: 'm1',
  durations: CACHE_DURATIONS.mangadex,
};

/** One entry and its lock, as RedisSourceCache would answer them. */
class FakeSourceCache implements SourceCache {
  entry: CacheLookup<string> = { state: 'absent' };
  locked = false;
  readonly written: string[] = [];
  /** Entry written by "another request" while this one waits for the lock. */
  arrivesAfterReads?: number;
  reads = 0;

  readMany<T>(keys: readonly CacheKey[]): Promise<CacheLookup<T>[]> {
    this.reads += 1;
    if (this.arrivesAfterReads !== undefined && this.reads > this.arrivesAfterReads) {
      this.entry = { state: 'fresh', data: 'from another request', fetchedAt: 0 };
    }
    return Promise.resolve(keys.map(() => this.entry as CacheLookup<T>));
  }

  write<T>(_key: CacheKey, data: T): Promise<void> {
    this.written.push(String(data));
    this.entry = { state: 'fresh', data: String(data), fetchedAt: 0 };
    return Promise.resolve();
  }

  acquireLock(): Promise<boolean> {
    if (this.locked) return Promise.resolve(false);
    this.locked = true;
    return Promise.resolve(true);
  }
}

const source = (answer: Result<string, 'SOURCE_UNAVAILABLE' | 'NOT_FOUND'>) => {
  const calls: number[] = [];
  const fetch = () => {
    calls.push(calls.length);
    return Promise.resolve(answer);
  };
  return { calls, fetch };
};

const noWait = { sleep: () => Promise.resolve() };

describe('readThrough', () => {
  it('[NFR-RES-02] stale cache is served when the source fails', async () => {
    const cache = new FakeSourceCache();
    cache.entry = { state: 'stale', data: 'Berserk (cached)', fetchedAt: 0 };
    const failing = source(err('SOURCE_UNAVAILABLE'));

    expect(await readThrough(cache, key, failing.fetch, noWait)).toEqual(ok('Berserk (cached)'));
    expect(failing.calls).toHaveLength(1);
    expect(cache.written).toEqual([]);
  });

  it('[NFR-RES-02] without any entry a failing source gives SOURCE_UNAVAILABLE', async () => {
    const failing = source(err('SOURCE_UNAVAILABLE'));

    expect(await readThrough(new FakeSourceCache(), key, failing.fetch, noWait)).toEqual(
      err('SOURCE_UNAVAILABLE'),
    );
  });

  it('[ADR-009] a stale entry is not served for a work the source no longer has', async () => {
    const cache = new FakeSourceCache();
    cache.entry = { state: 'stale', data: 'Berserk (cached)', fetchedAt: 0 };

    expect(await readThrough(cache, key, source(err('NOT_FOUND')).fetch, noWait)).toEqual(
      err('NOT_FOUND'),
    );
  });

  it('[ADR-009] a fresh entry is served without calling the source', async () => {
    const cache = new FakeSourceCache();
    cache.entry = { state: 'fresh', data: 'Berserk (cached)', fetchedAt: 0 };
    const answering = source(ok('Berserk'));

    expect(await readThrough(cache, key, answering.fetch, noWait)).toEqual(ok('Berserk (cached)'));
    expect(answering.calls).toEqual([]);
  });

  it('[ADR-009] a stale entry is refreshed when the source answers', async () => {
    const cache = new FakeSourceCache();
    cache.entry = { state: 'stale', data: 'Berserk (cached)', fetchedAt: 0 };

    expect(await readThrough(cache, key, source(ok('Berserk')).fetch, noWait)).toEqual(
      ok('Berserk'),
    );
    expect(cache.written).toEqual(['Berserk']);
  });

  it('[ADR-009] a request without the lock waits for the entry instead of calling the source', async () => {
    const cache = new FakeSourceCache();
    cache.locked = true;
    cache.arrivesAfterReads = 2;
    const answering = source(ok('Berserk'));

    expect(await readThrough(cache, key, answering.fetch, noWait)).toEqual(
      ok('from another request'),
    );
    expect(answering.calls).toEqual([]);
  });

  it('[ADR-009] a request without the lock serves the stale entry at once', async () => {
    const cache = new FakeSourceCache();
    cache.locked = true;
    cache.entry = { state: 'stale', data: 'Berserk (cached)', fetchedAt: 0 };
    const answering = source(ok('Berserk'));

    expect(await readThrough(cache, key, answering.fetch, noWait)).toEqual(ok('Berserk (cached)'));
    expect(answering.calls).toEqual([]);
  });
});
