// Inbound rate limit and outbound tokens (specs 4.4). Global: `@RateLimit()` puts the guard on
// routes of any module, and the source adapters (T-305) inject OUTBOUND_TOKENS and SOURCE_PAUSE.
import { Global, Module } from '@nestjs/common';
import type { Redis } from '@upstash/redis';

import { REDIS } from '../cache/cache.module.js';
import { APP_CONFIG } from '../config/config.module.js';
import type { AppConfig } from '../config/env.js';
import { ErrorReporter } from '../observability/error-reporter.js';
import { INBOUND_LIMITER } from './inbound-limiter.js';
import { RedisInboundLimiter } from './inbound-limiter.redis.js';
import { DEFAULT_INBOUND_POLICIES, INBOUND_POLICIES } from './inbound-policies.js';
import type { InboundPolicies } from './inbound-policies.js';
import { InboundRateLimitGuard } from './inbound-rate-limit.guard.js';
import { OUTBOUND_TOKENS } from './outbound-tokens.js';
import { RedisOutboundTokens } from './outbound-tokens.redis.js';
import { SOURCE_PAUSE } from './source-pause.js';
import { RedisSourcePause } from './source-pause.redis.js';

@Global()
@Module({
  providers: [
    { provide: INBOUND_POLICIES, useValue: DEFAULT_INBOUND_POLICIES },
    {
      provide: INBOUND_LIMITER,
      useFactory: (
        redis: Redis,
        config: AppConfig,
        policies: InboundPolicies,
        reporter: ErrorReporter,
      ) => new RedisInboundLimiter(redis, config.REDIS_PREFIX, policies, reporter),
      inject: [REDIS, APP_CONFIG, INBOUND_POLICIES, ErrorReporter],
    },
    {
      provide: OUTBOUND_TOKENS,
      useFactory: (redis: Redis, config: AppConfig, reporter: ErrorReporter) =>
        new RedisOutboundTokens(redis, config.REDIS_PREFIX, reporter),
      inject: [REDIS, APP_CONFIG, ErrorReporter],
    },
    {
      provide: SOURCE_PAUSE,
      useFactory: (redis: Redis, config: AppConfig, reporter: ErrorReporter) =>
        new RedisSourcePause(redis, config.REDIS_PREFIX, reporter),
      inject: [REDIS, APP_CONFIG, ErrorReporter],
    },
    InboundRateLimitGuard,
  ],
  exports: [
    INBOUND_POLICIES,
    INBOUND_LIMITER,
    OUTBOUND_TOKENS,
    SOURCE_PAUSE,
    InboundRateLimitGuard,
  ],
})
export class RateLimitModule {}
