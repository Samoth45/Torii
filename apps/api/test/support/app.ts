// Starts the API on a random port against test containers, and calls it as the front proxy does.
import type { INestApplication } from '@nestjs/common';
import type { TestDatabase } from '@torii/db/testing';

import { createApp } from '../../src/app.factory.js';
import { parseEnv } from '../../src/common/config/env.js';
import type { TestRedis } from './redis.js';

export const PROXY_SECRET = 'proxy-secret-for-tests-0123456789abcdef';

export interface TestApi {
  get(path: string): Promise<{ status: number; headers: Headers; body: unknown }>;
  close(): Promise<void>;
}

export const startTestApi = async (database: TestDatabase, redis: TestRedis): Promise<TestApi> => {
  const app: INestApplication = await createApp(
    parseEnv({
      APP_ENV: 'ci',
      APP_ORIGIN: 'http://localhost:3000',
      DATABASE_URL: database.urlFor('app_api'),
      JOBS_DATABASE_URL: database.urlFor('app_jobs'),
      UPSTASH_REDIS_REST_URL: redis.url,
      UPSTASH_REDIS_REST_TOKEN: redis.token,
      REDIS_PREFIX: 'ci',
      PROXY_SECRET,
      CRON_SECRET: 'cron-secret-for-tests-0123456789abcdef',
      RATE_LIMIT_SALT: 'rate-limit-salt-for-tests-0123456789ab',
      SOURCES_MODE: 'fixtures',
      IMAGE_PROXY_SECRET: 'image-proxy-secret-for-tests-0123456789',
    }),
    { logger: false },
  );
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  return {
    get: async (path) => {
      const response = await fetch(`${base}/api${path}`, {
        headers: { 'x-proxy-secret': PROXY_SECRET },
      });
      return { status: response.status, headers: response.headers, body: await response.json() };
    },
    close: () => app.close(),
  };
};
