// Test app of the rate limit and the source cache (unit tests with Redis down, integration tests
// with a real Redis): routes limited like those of specs 4.4, and a catalogue route that reads
// the source cache and takes an outbound token before calling a fake source.
import { Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { err, ok } from '@torii/shared';
import type { Result } from '@torii/shared';

import { configureApp } from '../../app.setup.js';
import { CacheModule } from '../cache/cache.module.js';
import { CACHE_DURATIONS, SOURCE_CACHE, readThrough } from '../cache/source-cache.js';
import type { SourceCache } from '../cache/source-cache.js';
import { ConfigModule } from '../config/config.module.js';
import { parseEnv } from '../config/env.js';
import { ErrorsModule } from '../errors/errors.module.js';
import { TestObservabilityModule } from '../observability/observability.testing.js';
import { setCurrentUserId } from '../security/current-user.js';
import { SecurityModule } from '../security/security.module.js';
import { DEFAULT_INBOUND_POLICIES, INBOUND_POLICIES } from './inbound-policies.js';
import type { InboundPolicies } from './inbound-policies.js';
import { OUTBOUND_TOKENS } from './outbound-tokens.js';
import type { OutboundTokens } from './outbound-tokens.js';
import { RateLimit } from './rate-limit.decorator.js';
import { RateLimitModule } from './rate-limit.module.js';

export const TEST_PROXY_SECRET = 'proxy-secret-for-tests-0123456789abcdef';
export const TEST_APP_ORIGIN = 'http://localhost:3000';
/** Stands for SessionGuard (T-502) in these tests: the user id of the request. */
export const TEST_USER_HEADER = 'x-test-user';

/** The fake source of `GET /api/test/catalog/:id`: counts its calls, can fail. */
export const fakeSource = {
  calls: 0,
  failing: false,
  reset(): void {
    this.calls = 0;
    this.failing = false;
  },
};

@Controller('test')
class RateLimitTestController {
  constructor(
    @Inject(SOURCE_CACHE) private readonly cache: SourceCache,
    @Inject(OUTBOUND_TOKENS) private readonly tokens: OutboundTokens,
  ) {}

  @Post('push')
  @HttpCode(200)
  @RateLimit('syncPush')
  push(): unknown {
    return { pushed: true };
  }

  @Post('recommendations')
  @HttpCode(200)
  @RateLimit('recommendations')
  recommendations(): unknown {
    return { recommended: true };
  }

  @Get('pull')
  pull(): unknown {
    return { pulled: true };
  }

  @Get('catalog')
  async catalog(): Promise<unknown> {
    const key = {
      source: 'mangadex',
      resource: 'manga',
      id: 'm1',
      durations: CACHE_DURATIONS.mangadex,
    } as const;
    const result = await readThrough(
      this.cache,
      key,
      async (): Promise<Result<string, 'SOURCE_UNAVAILABLE'>> => {
        if (!(await this.tokens.acquire('mangadex'))) return err('SOURCE_UNAVAILABLE');
        fakeSource.calls += 1;
        return fakeSource.failing ? err('SOURCE_UNAVAILABLE') : ok('Berserk');
      },
    );
    return 'error' in result ? { error: result.error } : { title: result.value };
  }
}

export interface RateLimitTestApp {
  readonly app: INestApplication;
  readonly baseUrl: string;
  close(): Promise<void>;
}

export const startRateLimitTestApp = async (options: {
  redisUrl: string;
  redisToken: string;
  redisPrefix?: string;
  policies?: Partial<InboundPolicies>;
}): Promise<RateLimitTestApp> => {
  const config = parseEnv({
    APP_ENV: 'ci',
    APP_ORIGIN: TEST_APP_ORIGIN,
    DATABASE_URL: 'postgres://app_api:app_api@127.0.0.1:1/postgres',
    JOBS_DATABASE_URL: 'postgres://app_jobs:app_jobs@127.0.0.1:1/postgres',
    UPSTASH_REDIS_REST_URL: options.redisUrl,
    UPSTASH_REDIS_REST_TOKEN: options.redisToken,
    REDIS_PREFIX: options.redisPrefix ?? 'ci',
    PROXY_SECRET: TEST_PROXY_SECRET,
    CRON_SECRET: 'cron-secret-for-tests-0123456789abcdef',
    RATE_LIMIT_SALT: 'rate-limit-salt-for-tests-0123456789ab',
    SOURCES_MODE: 'fixtures',
    IMAGE_PROXY_SECRET: 'image-proxy-secret-for-tests-0123456789',
  });
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot(config),
      TestObservabilityModule,
      ErrorsModule,
      SecurityModule,
      CacheModule,
      RateLimitModule,
    ],
    controllers: [RateLimitTestController],
  })
    .overrideProvider(INBOUND_POLICIES)
    .useValue({ ...DEFAULT_INBOUND_POLICIES, ...options.policies })
    .compile();
  const app = configureApp(moduleRef.createNestApplication({ logger: false }));
  app.use((request: { headers: Record<string, unknown> }, _response: unknown, next: () => void) => {
    const user = request.headers[TEST_USER_HEADER];
    if (typeof user === 'string') setCurrentUserId(request, user);
    next();
  });
  await app.listen(0, '127.0.0.1');
  return {
    app,
    baseUrl: `${await app.getUrl()}/api`,
    close: () => app.close(),
  };
};

/** The fetch `Response` members read here: typed locally, see `tsconfig.vercel.json`. */
interface TestResponse {
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  json(): Promise<unknown>;
}

/** A call through the front proxy, with the CSRF headers on writes. */
export const callTestApp = async (
  testApp: RateLimitTestApp,
  method: 'GET' | 'POST',
  path: string,
  headers: Record<string, string> = {},
) => {
  const writeHeaders =
    method === 'POST' ? { 'x-requested-with': 'torii', origin: TEST_APP_ORIGIN } : {};
  const response = (await fetch(`${testApp.baseUrl}${path}`, {
    method,
    headers: { 'x-proxy-secret': TEST_PROXY_SECRET, ...writeHeaders, ...headers },
  })) as unknown as TestResponse;
  return {
    status: response.status,
    retryAfter: response.headers.get('retry-after'),
    body: await response.json(),
  };
};
