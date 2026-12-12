// GET /api/health against real Postgres and Redis containers (specs 4.3, ADR-024, NFR-OPS-01).
import type { INestApplication } from '@nestjs/common';
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app.factory.js';
import { parseEnv } from '../src/common/config/env.js';
import { startTestRedis } from './support/redis.js';
import type { TestRedis } from './support/redis.js';

const PROXY_SECRET = 'proxy-secret-for-tests-0123456789abcdef';

let database: TestDatabase;
let redis: TestRedis;

beforeAll(async () => {
  [database, redis] = await Promise.all([startTestDatabase(), startTestRedis()]);
});

afterAll(async () => {
  await Promise.all([database?.stop(), redis?.stop()]);
});

const envFor = (overrides: Record<string, string>) =>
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
    ...overrides,
  });

const health = async (overrides: Record<string, string> = {}) => {
  const app: INestApplication = await createApp(envFor(overrides), { logger: false });
  try {
    await app.listen(0, '127.0.0.1');
    // Called through the front proxy in production: the proxy secret is required (D-02).
    const response = await fetch(`${await app.getUrl()}/api/health`, {
      headers: { 'x-proxy-secret': PROXY_SECRET },
    });
    return { status: response.status, body: await response.json() };
  } finally {
    await app.close();
  }
};

describe('GET /api/health', () => {
  it('[NFR-OPS-01] health reports database and cache status', async () => {
    expect(await health()).toEqual({ status: 200, body: { postgres: 'ok', redis: 'ok' } });

    expect(await health({ UPSTASH_REDIS_REST_TOKEN: 'wrong-token' })).toEqual({
      status: 503,
      body: { postgres: 'ok', redis: 'down' },
    });

    expect(
      await health({
        DATABASE_URL: 'postgres://app_api:app_api@127.0.0.1:1/postgres',
        UPSTASH_REDIS_REST_URL: 'http://127.0.0.1:1',
      }),
    ).toEqual({ status: 503, body: { postgres: 'down', redis: 'down' } });
  });
});
