// Upstash Redis client (ADR-009, D-23). REST over HTTP: no connection to open at cold start.
import { Global, Module } from '@nestjs/common';
import { Redis } from '@upstash/redis';

import { APP_CONFIG } from '../config/config.module.js';
import type { AppConfig } from '../config/env.js';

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
  ],
  exports: [REDIS],
})
export class CacheModule {}
