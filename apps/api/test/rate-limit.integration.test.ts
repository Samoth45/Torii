// Rate limits, outbound tokens and source cache against a real Redis behind the Upstash REST
// emulator (D-23): the scripts of @upstash/ratelimit run for real.
import { Redis } from '@upstash/redis';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { CACHE_DURATIONS } from '../src/common/cache/source-cache.js';
import type { CacheKey } from '../src/common/cache/source-cache.js';
import { RedisSourceCache } from '../src/common/cache/source-cache.redis.js';
import { ErrorReporter } from '../src/common/observability/error-reporter.js';
import { InMemoryServerErrorLog } from '../src/common/observability/observability.testing.js';
import { DEFAULT_INBOUND_POLICIES } from '../src/common/rate-limit/inbound-policies.js';
import { RedisOutboundTokens } from '../src/common/rate-limit/outbound-tokens.redis.js';
import {
  callTestApp,
  fakeSource,
  startRateLimitTestApp,
} from '../src/common/rate-limit/rate-limit.testing.js';
import type { RateLimitTestApp } from '../src/common/rate-limit/rate-limit.testing.js';
import { startTestRedis } from './support/redis.js';
import type { TestRedis } from './support/redis.js';

let redis: TestRedis;
let client: Redis;
let testApp: RateLimitTestApp;

const reporter = () => new ErrorReporter(new InMemoryServerErrorLog());

beforeAll(async () => {
  redis = await startTestRedis();
  client = new Redis({ url: redis.url, token: redis.token, retry: false, enableTelemetry: false });
  testApp = await startRateLimitTestApp({
    redisUrl: redis.url,
    redisToken: redis.token,
    policies: {
      syncPush: { ...DEFAULT_INBOUND_POLICIES.syncPush, limit: 3 },
      recommendations: { ...DEFAULT_INBOUND_POLICIES.recommendations, limit: 2 },
    },
  });
}, 120_000);

afterAll(async () => {
  await testApp?.close();
  await redis?.stop();
});

beforeEach(async () => {
  await client.flushdb();
  fakeSource.reset();
});

const pushAs = (user: string) =>
  callTestApp(testApp, 'POST', '/test/push', { 'x-test-user': user });
const recommendFrom = (ip: string) =>
  callTestApp(testApp, 'POST', '/test/recommendations', { 'x-client-ip': ip });

describe('inbound rate limit', () => {
  it('[NFR-SEC-03] push is rate limited per user', async () => {
    for (let call = 0; call < 3; call += 1) {
      expect(await pushAs('user-1')).toMatchObject({ status: 200 });
    }

    const refused = await pushAs('user-1');
    expect(refused).toMatchObject({ status: 429, body: { error: { code: 'RATE_LIMITED' } } });
    expect(Number(refused.retryAfter)).toBeGreaterThanOrEqual(1);
    expect(Number(refused.retryAfter)).toBeLessThanOrEqual(60);
    // Another user has its own quota, and the pull is never limited (D-18).
    expect(await pushAs('user-2')).toMatchObject({ status: 200 });
    for (let call = 0; call < 5; call += 1) {
      expect(
        await callTestApp(testApp, 'GET', '/test/pull', { 'x-test-user': 'user-1' }),
      ).toMatchObject({ status: 200 });
    }
  });

  it('[NFR-SEC-03] guests with different ips have separate limits', async () => {
    expect(await recommendFrom('203.0.113.7')).toMatchObject({ status: 200 });
    expect(await recommendFrom('203.0.113.7')).toMatchObject({ status: 200 });
    expect(await recommendFrom('203.0.113.7')).toMatchObject({ status: 429 });

    expect(await recommendFrom('203.0.113.8')).toMatchObject({ status: 200 });
    expect(await recommendFrom('2001:db8::1')).toMatchObject({ status: 200 });
    // Redis holds the hashed IP only, and every key expires (eviction, D-44).
    const keys = await client.keys('*');
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.join(' ')).not.toMatch(/203\.0\.113|2001:db8/);
    for (const key of keys) expect(await client.pttl(key)).toBeGreaterThan(0);
  });
});

describe('outbound tokens', () => {
  it('[SRC-06] outbound calls never exceed the source limit', async () => {
    // Two API instances share the quota of MangaDex (4 per second), 10 calls each at once.
    const instances = [
      new RedisOutboundTokens(client, 'ci', reporter()),
      new RedisOutboundTokens(client, 'ci', reporter()),
    ];
    // Start just after a window begins, so the first window is (almost) whole.
    while (Date.now() % 1_000 > 50) await new Promise((resolve) => setTimeout(resolve, 5));
    const start = Date.now();
    const grants: number[] = [];

    const results = await Promise.all(
      instances.flatMap((tokens) =>
        Array.from({ length: 10 }, async () => {
          const granted = await tokens.acquire('mangadex');
          if (granted) grants.push(Date.now());
          return granted;
        }),
      ),
    );

    // A grant seen before the end of window k was counted in window k or before: at most
    // 4 × (k + 1) grants then.
    const firstWindow = Math.floor(start / 1_000);
    const lastWindow = Math.floor(Math.max(...grants) / 1_000);
    for (let window = firstWindow; window <= lastWindow; window += 1) {
      const seen = grants.filter((time) => time < (window + 1) * 1_000).length;
      expect(seen).toBeLessThanOrEqual(4 * (window - firstWindow + 1));
    }
    // Calls wait for the next window, up to 2 s, then give up.
    expect(grants.length).toBeGreaterThan(4);
    expect(results.filter((granted) => !granted).length).toBeGreaterThan(0);
    expect(Date.now() - start).toBeLessThan(3_500);
  });

  it('[SRC-06] a token answered after its window ends is not used', async () => {
    // The fixed window key of @upstash/ratelimit expires 1 s after its first use. A request that
    // reaches Redis late counts again in an expired window: its token would be a second call in
    // the next window. Here one call per second, and the first request of `slow` arrives 1.3 s late.
    const limits = { mangadex: 1, jikan: 1, tmdb: 1 };
    let delayed = false;
    const slowClient = new Proxy(client, {
      get(target, property) {
        const value: unknown = Reflect.get(target, property, target);
        if (typeof value !== 'function') return value;
        const method = value as (...args: unknown[]) => unknown;
        if (property !== 'evalsha' && property !== 'eval') return method.bind(target);
        return async (...args: unknown[]) => {
          if (!delayed) {
            delayed = true;
            await new Promise((resolve) => setTimeout(resolve, 1_300));
          }
          return method.apply(target, args);
        };
      },
    });
    const fast = new RedisOutboundTokens(client, 'ci', reporter(), limits, 3_000);
    const slow = new RedisOutboundTokens(slowClient, 'ci', reporter(), limits, 3_000);
    while (Date.now() % 1_000 > 50) await new Promise((resolve) => setTimeout(resolve, 5));
    const start = Date.now();
    const grants: number[] = [];
    const grant = async (tokens: RedisOutboundTokens) => {
      if (await tokens.acquire('mangadex')) grants.push(Date.now());
    };

    await Promise.all([
      grant(fast),
      grant(slow),
      (async () => {
        // Second call of `fast`, early in the next window, before the late request arrives.
        await new Promise((resolve) => setTimeout(resolve, 1_100 - (Date.now() - start)));
        await grant(fast);
      })(),
    ]);

    const windows = grants.map((time) => Math.floor(time / 1_000));
    expect(grants).toHaveLength(3);
    expect(new Set(windows).size).toBe(3);
  });
});

describe('source cache', () => {
  const key: CacheKey = {
    source: 'mangadex',
    resource: 'manga',
    id: 'm1',
    durations: { freshSeconds: 60, servableSeconds: 3_600 },
  };
  const other: CacheKey = { ...key, id: 'm2', params: 'fr' };

  it('[NFR-RES-02] stale cache is served when the source fails', async () => {
    expect(await callTestApp(testApp, 'GET', '/test/catalog')).toMatchObject({
      body: { title: 'Berserk' },
    });
    expect(fakeSource.calls).toBe(1);
    // Older than the fresh duration of MangaDex (24 h), within the servable one (30 days).
    const stored = 'ci:cache:mangadex:manga:m1';
    const twoDaysAgo = Date.now() - 2 * 24 * 3_600 * 1_000;
    await client.set(stored, { data: 'Berserk (cached)', fetchedAt: twoDaysAgo }, { ex: 60 });
    // The lock of the first refresh is gone after its 10 s ttl.
    await client.del('ci:lock:cache:mangadex:manga:m1');
    fakeSource.failing = true;

    expect(await callTestApp(testApp, 'GET', '/test/catalog')).toMatchObject({
      status: 200,
      body: { title: 'Berserk (cached)' },
    });
    expect(fakeSource.calls).toBe(2);
    expect(CACHE_DURATIONS.mangadex.freshSeconds).toBe(24 * 3_600);
  });

  it('[ADR-009] keys of one response are read in a single MGET, ttl = servable duration', async () => {
    let now = 1_000_000;
    // Without auto-pipelining, the client is not a proxy: the spy sees every MGET.
    const plain = new Redis({
      url: redis.url,
      token: redis.token,
      retry: false,
      enableTelemetry: false,
      enableAutoPipelining: false,
    });
    const cache = new RedisSourceCache(plain, 'ci', reporter(), () => now);
    await cache.write(key, { title: 'Berserk' });
    await cache.write(other, { title: 'Vagabond' });
    const mget = vi.spyOn(plain, 'mget');

    expect(await cache.readMany([key, other, { ...key, id: 'm3' }])).toEqual([
      { state: 'fresh', data: { title: 'Berserk' }, fetchedAt: 1_000_000 },
      { state: 'fresh', data: { title: 'Vagabond' }, fetchedAt: 1_000_000 },
      { state: 'absent' },
    ]);
    expect(mget).toHaveBeenCalledTimes(1);
    now += 61_000;
    expect((await cache.readMany([key]))[0]).toMatchObject({ state: 'stale' });
    now += 3_600_000;
    expect((await cache.readMany([key]))[0]).toEqual({ state: 'absent' });
    expect(await client.ttl('ci:cache:mangadex:manga:m2:fr')).toBeGreaterThan(3_590);
    mget.mockRestore();
  });

  it('[D-44] the refresh lock is taken once and released by its ttl, without DEL', async () => {
    const cache = new RedisSourceCache(client, 'ci', reporter());

    expect(await cache.acquireLock(key)).toBe(true);
    expect(await cache.acquireLock(key)).toBe(false);
    const ttl = await client.ttl('ci:lock:cache:mangadex:manga:m1');
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(10);
  });
});
