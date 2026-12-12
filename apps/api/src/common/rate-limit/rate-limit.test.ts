import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Redis } from '@upstash/redis';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { parseEnv } from '../config/env.js';
import { ApiError } from '../errors/api-error.js';
import { ErrorReporter } from '../observability/error-reporter.js';
import { InMemoryServerErrorLog } from '../observability/observability.testing.js';
import { setClientIp } from '../security/client-ip.js';
import { setCurrentUserId } from '../security/current-user.js';
import { hashIp } from './hashed-ip.js';
import type { InboundDecision, InboundLimiter } from './inbound-limiter.js';
import { DEFAULT_INBOUND_POLICIES } from './inbound-policies.js';
import type { InboundPolicyName } from './inbound-policies.js';
import { InboundRateLimitGuard, RATE_LIMIT_POLICY } from './inbound-rate-limit.guard.js';
import { RedisOutboundTokens } from './outbound-tokens.redis.js';
import { callTestApp, fakeSource, startRateLimitTestApp } from './rate-limit.testing.js';
import type { RateLimitTestApp } from './rate-limit.testing.js';

const SALT = 'rate-limit-salt-for-tests-0123456789ab';

class RecordingLimiter implements InboundLimiter {
  readonly checks: { policy: InboundPolicyName; identifier: string }[] = [];
  decision: InboundDecision = { allowed: true };

  check(policy: InboundPolicyName, identifier: string): Promise<InboundDecision> {
    this.checks.push({ policy, identifier });
    return Promise.resolve(this.decision);
  }
}

const config = parseEnv({
  APP_ENV: 'ci',
  APP_ORIGIN: 'http://localhost:3000',
  DATABASE_URL: 'postgres://app_api:app_api@127.0.0.1:1/postgres',
  JOBS_DATABASE_URL: 'postgres://app_jobs:app_jobs@127.0.0.1:1/postgres',
  UPSTASH_REDIS_REST_URL: 'http://127.0.0.1:1',
  UPSTASH_REDIS_REST_TOKEN: 'token',
  REDIS_PREFIX: 'ci',
  PROXY_SECRET: 'proxy-secret-for-tests-0123456789abcdef',
  CRON_SECRET: 'cron-secret-for-tests-0123456789abcdef',
  RATE_LIMIT_SALT: SALT,
  SOURCES_MODE: 'fixtures',
  IMAGE_PROXY_SECRET: 'image-proxy-secret-for-tests-0123456789',
});

const contextFor = (policy: InboundPolicyName | undefined, request: object) => {
  const headers: Record<string, string> = {};
  const handler = () => undefined;
  if (policy !== undefined) Reflect.defineMetadata(RATE_LIMIT_POLICY, policy, handler);
  const context = {
    getHandler: () => handler,
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({ setHeader: (name: string, value: string) => (headers[name] = value) }),
    }),
  } as unknown as ExecutionContext;
  return { context, headers };
};

const guardWith = (limiter: InboundLimiter) =>
  new InboundRateLimitGuard(new Reflector(), config, DEFAULT_INBOUND_POLICIES, limiter);

describe('inbound rate limit guard', () => {
  it('[NFR-SEC-03] the quota key is the user, else the hashed visitor ip, never the ip itself', async () => {
    const limiter = new RecordingLimiter();
    const guard = guardWith(limiter);
    const signedIn = {};
    setCurrentUserId(signedIn, 'user-1');
    setClientIp(signedIn, '203.0.113.7');
    const guest = {};
    setClientIp(guest, '203.0.113.7');

    await guard.canActivate(contextFor('syncPush', signedIn).context);
    await guard.canActivate(contextFor('recommendations', signedIn).context);
    await guard.canActivate(contextFor('recommendations', guest).context);
    // `GET /auth/*` is keyed by IP even for a signed-in user.
    await guard.canActivate(contextFor('auth', signedIn).context);

    const hashed = `ip:${hashIp('203.0.113.7', SALT)}`;
    expect(limiter.checks).toEqual([
      { policy: 'syncPush', identifier: 'user:user-1' },
      { policy: 'recommendations', identifier: 'user:user-1' },
      { policy: 'recommendations', identifier: hashed },
      { policy: 'auth', identifier: hashed },
    ]);
    expect(JSON.stringify(limiter.checks)).not.toContain('203.0.113');
  });

  it('[NFR-SEC-03] the hashed ip is an HMAC truncated to 16 bytes, keyed by the salt', () => {
    const hashed = hashIp('203.0.113.7', SALT);
    expect(Buffer.from(hashed, 'base64url')).toHaveLength(16);
    expect(hashIp('203.0.113.7', SALT)).toBe(hashed);
    expect(hashIp('203.0.113.8', SALT)).not.toBe(hashed);
    expect(hashIp('203.0.113.7', `${SALT}x`)).not.toBe(hashed);
  });

  it('[D-26] without user nor trusted ip the route is not limited', async () => {
    const limiter = new RecordingLimiter();
    limiter.decision = { allowed: false, retryAfterSeconds: 30 };

    expect(await guardWith(limiter).canActivate(contextFor('recommendations', {}).context)).toBe(
      true,
    );
    expect(await guardWith(limiter).canActivate(contextFor('syncPush', {}).context)).toBe(true);
    expect(limiter.checks).toEqual([]);
  });

  it('[NFR-SEC-03] a refusal is 429 RATE_LIMITED with Retry-After', async () => {
    const limiter = new RecordingLimiter();
    limiter.decision = { allowed: false, retryAfterSeconds: 42 };
    const request = {};
    setCurrentUserId(request, 'user-1');
    const { context, headers } = contextFor('syncPush', request);

    const refusal = await guardWith(limiter)
      .canActivate(context)
      .catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(ApiError);
    expect(refusal).toMatchObject({ status: 429, code: 'RATE_LIMITED' });
    expect(headers).toEqual({ 'Retry-After': '42' });
  });

  it('[D-18] routes without a policy, the sync pull among them, are never limited', async () => {
    const limiter = new RecordingLimiter();
    limiter.decision = { allowed: false, retryAfterSeconds: 30 };
    const request = {};
    setCurrentUserId(request, 'user-1');

    expect(await guardWith(limiter).canActivate(contextFor(undefined, request).context)).toBe(true);
    expect(limiter.checks).toEqual([]);
    expect(Object.keys(DEFAULT_INBOUND_POLICIES).sort()).toEqual([
      'auth',
      'importsResolve',
      'recommendations',
      'syncPush',
    ]);
  });
});

describe('Redis down', () => {
  let testApp: RateLimitTestApp;

  beforeAll(async () => {
    // Nothing listens on port 1: every Redis command fails at once.
    testApp = await startRateLimitTestApp({ redisUrl: 'http://127.0.0.1:1', redisToken: 'token' });
  });

  afterAll(async () => {
    await testApp?.close();
  });

  beforeEach(() => fakeSource.reset());

  it('[NFR-RES-01] API keeps working when Redis is down', async () => {
    const user = { 'x-test-user': 'user-1' };
    const guest = { 'x-client-ip': '203.0.113.7' };
    // Limits far below the number of calls: none applies, the requests all pass.
    for (let call = 0; call < 3; call += 1) {
      expect(await callTestApp(testApp, 'POST', '/test/push', user)).toMatchObject({ status: 200 });
      expect(await callTestApp(testApp, 'POST', '/test/recommendations', guest)).toMatchObject({
        status: 200,
      });
    }
    expect(await callTestApp(testApp, 'GET', '/test/pull', user)).toMatchObject({ status: 200 });
    // No cache, and no outbound token: the source is not called (SRC-06), the route still answers.
    expect(await callTestApp(testApp, 'GET', '/test/catalog')).toEqual({
      status: 200,
      retryAfter: null,
      body: { error: 'SOURCE_UNAVAILABLE' },
    });
    expect(fakeSource.calls).toBe(0);
  });

  it('[SRC-06] without Redis no outbound token is given, so the source is never called', async () => {
    const tokens = new RedisOutboundTokens(
      new Redis({
        url: 'http://127.0.0.1:1',
        token: 'token',
        retry: false,
        enableTelemetry: false,
      }),
      'ci',
      new ErrorReporter(new InMemoryServerErrorLog()),
    );

    expect(await tokens.acquire('mangadex')).toBe(false);
    expect(await tokens.acquire('tmdb')).toBe(false);
  });
});
