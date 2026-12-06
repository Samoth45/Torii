// Upstash Redis client (ADR-009, D-23) and the source cache (specs 4.5). REST over HTTP: no
// connection to open at cold start.
import { Global, Module } from '@nestjs/common';
import { Redis } from '@upstash/redis';

import { APP_CONFIG } from '../config/config.module.js';
import type { AppConfig } from '../config/env.js';
import { ErrorReporter } from '../observability/error-reporter.js';
import { SOURCE_CACHE } from './source-cache.js';
import { RedisSourceCache } from './source-cache.redis.js';

export const REDIS = Symbol('REDIS');

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      useFactory: (config: AppConfig) =>
        new Redis({
          url: config.UPSTASH_REDIS_REST_URL,
          token: config.UPSTASH_REDIS_REST_TOKEN,
          // Fail fast: the callers (cache, rate limits, health) decide what a failure means.
          retry: false,
          enableTelemetry: false,
        }),
      inject: [APP_CONFIG],
    },
    {
      provide: SOURCE_CACHE,
      useFactory: (redis: Redis, config: AppConfig, reporter: ErrorReporter) =>
        new RedisSourceCache(redis, config.REDIS_PREFIX, reporter),
      inject: [REDIS, APP_CONFIG, ErrorReporter],
    },
  ],
  exports: [REDIS, SOURCE_CACHE],
})
export class CacheModule {}
