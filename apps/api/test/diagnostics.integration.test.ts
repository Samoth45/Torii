// GET /api/diagnostics/client-ip (D-47): the IP the API sees, for the staging smoke test of
// NFR-SEC-03. Only outside production, and only with DIAGNOSTICS_TOKEN; otherwise a plain 404.
import type { INestApplication } from '@nestjs/common';
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app.factory.js';
import { parseEnv } from '../src/common/config/env.js';
import { startTestRedis } from './support/redis.js';
import type { TestRedis } from './support/redis.js';

const PROXY_SECRET = 'proxy-secret-for-tests-0123456789abcdef';
const DIAGNOSTICS_TOKEN = 'diagnostics-token-for-tests-0123456789';
const VISITOR_IP = '203.0.113.7';

let database: TestDatabase;
let redis: TestRedis;

beforeAll(async () => {
  [database, redis] = await Promise.all([startTestDatabase(), startTestRedis()]);
});

afterAll(async () => {
  await Promise.all([database?.stop(), redis?.stop()]);
});

const withApp = async <T>(
  overrides: Record<string, string>,
  run: (baseUrl: string) => Promise<T>,
): Promise<T> => {
  const config = parseEnv({
    APP_ENV: 'staging',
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
    MANGADEX_USER_AGENT: 'Torii-test/0.1',
    DIAGNOSTICS_TOKEN,
    ...overrides,
  });
  const app: INestApplication = await createApp(config, { logger: false });
  try {
    await app.listen(0, '127.0.0.1');
    return await run(`${await app.getUrl()}/api`);
  } finally {
    await app.close();
  }
};

const get = async (url: string, headers: Record<string, string>) => {
  const response = await fetch(url, { headers });
  return {
    status: response.status,
    cacheControl: response.headers.get('cache-control'),
    body: await response.json(),
  };
};

/** What the proxy sends (D-02, D-26), plus the token of the smoke test. */
const proxied = {
  'x-proxy-secret': PROXY_SECRET,
  'x-client-ip': VISITOR_IP,
  'x-diagnostics-token': DIAGNOSTICS_TOKEN,
};

/** A route that does not exist: the diagnostics route must not be told apart from it. */
const unknownRoute = (baseUrl: string) => get(`${baseUrl}/no-such-route`, proxied);

describe('GET /api/diagnostics/client-ip', () => {
  it('[D-47] does not exist in production, even with a valid token', async () => {
    await withApp({ APP_ENV: 'prod' }, async (baseUrl) => {
      const response = await get(`${baseUrl}/diagnostics/client-ip`, proxied);
      const unknown = await unknownRoute(baseUrl);

      expect(response.status).toBe(404);
      expect(response.body).toEqual(unknown.body);
      expect(response.body).toEqual({ error: { code: 'NOT_FOUND' } });
    });
  });

  it('[D-47] answers like a missing route without the right token', async () => {
    await withApp({}, async (baseUrl) => {
      const url = `${baseUrl}/diagnostics/client-ip`;
      const { 'x-diagnostics-token': _token, ...withoutToken } = proxied;
      const notFound = { status: 404, body: (await unknownRoute(baseUrl)).body };

      expect(await get(url, withoutToken)).toMatchObject(notFound);
      expect(
        await get(url, { ...proxied, 'x-diagnostics-token': 'wrong-token-0123456789abcdef01234' }),
      ).toMatchObject(notFound);
    });

    // No token configured (dev, ci): the route never answers.
    await withApp({ DIAGNOSTICS_TOKEN: '' }, async (baseUrl) => {
      expect(await get(`${baseUrl}/diagnostics/client-ip`, proxied)).toMatchObject({
        status: 404,
        body: { error: { code: 'NOT_FOUND' } },
      });
    });
  });

  it('[D-47] returns only the visitor ip the API sees, never cached', async () => {
    await withApp({}, async (baseUrl) => {
      const url = `${baseUrl}/diagnostics/client-ip`;

      expect(await get(url, proxied)).toEqual({
        status: 200,
        cacheControl: 'no-store',
        body: { ip: VISITOR_IP },
      });

      // Headers a visitor could forge are never read: only `x-client-ip` set by the proxy.
      const { 'x-client-ip': _ip, ...withoutClientIp } = proxied;
      expect(
        await get(url, {
          ...withoutClientIp,
          'x-forwarded-for': '198.51.100.1',
          'x-real-ip': '198.51.100.2',
        }),
      ).toMatchObject({ status: 200, body: { ip: null } });

      // Like every route, it needs the proxy secret (D-02).
      const { 'x-proxy-secret': _secret, ...direct } = proxied;
      expect(await get(url, direct)).toMatchObject({
        status: 403,
        body: { error: { code: 'ORIGIN_REJECTED' } },
      });
    });
  });
});
