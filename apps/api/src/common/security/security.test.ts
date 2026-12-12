import { Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PERMISSIONS_POLICY } from '@torii/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { configureApp } from '../../app.setup.js';
import { ConfigModule } from '../config/config.module.js';
import { parseEnv } from '../config/env.js';
import { ErrorsModule } from '../errors/errors.module.js';
import { TestObservabilityModule } from '../observability/observability.testing.js';
import { clientIpOf } from './client-ip.js';
import { SecurityModule } from './security.module.js';

const PROXY_SECRET = 'proxy-secret-for-tests-0123456789abcdef';
const CRON_SECRET = 'cron-secret-for-tests-0123456789abcdef';

@Controller()
class SecurityTestController {
  @Get('test/ip')
  ip(@Req() request: object): unknown {
    return { ip: clientIpOf(request) ?? null };
  }

  @Get('internal/test')
  internal(@Req() request: object): unknown {
    return { ip: clientIpOf(request) ?? null };
  }

  @Post('test/write')
  @HttpCode(200)
  write(): unknown {
    return { written: true };
  }

  @Post('internal/write')
  @HttpCode(200)
  internalWrite(): unknown {
    return { written: true };
  }
}

let app: INestApplication;
let baseUrl: string;

beforeAll(async () => {
  const config = parseEnv({
    APP_ENV: 'ci',
    APP_ORIGIN: 'http://localhost:3000',
    DATABASE_URL: 'postgres://app_api:app_api@127.0.0.1:1/postgres',
    JOBS_DATABASE_URL: 'postgres://app_jobs:app_jobs@127.0.0.1:1/postgres',
    UPSTASH_REDIS_REST_URL: 'http://127.0.0.1:1',
    UPSTASH_REDIS_REST_TOKEN: 'token',
    REDIS_PREFIX: 'ci',
    PROXY_SECRET,
    CRON_SECRET,
    RATE_LIMIT_SALT: 'rate-limit-salt-for-tests-0123456789ab',
    SOURCES_MODE: 'fixtures',
    IMAGE_PROXY_SECRET: 'image-proxy-secret-for-tests-0123456789',
  });
  const moduleRef = await Test.createTestingModule({
    imports: [ConfigModule.forRoot(config), TestObservabilityModule, ErrorsModule, SecurityModule],
    controllers: [SecurityTestController],
  }).compile();
  app = configureApp(moduleRef.createNestApplication({ logger: false }));
  await app.listen(0, '127.0.0.1');
  baseUrl = `${await app.getUrl()}/api`;
});

afterAll(async () => {
  await app?.close();
});

const get = async (path: string, headers: Record<string, string> = {}) => {
  const response = await fetch(`${baseUrl}${path}`, { headers });
  return { status: response.status, body: await response.json() };
};

const rejected = { status: 403, body: { error: { code: 'ORIGIN_REJECTED' } } };

describe('proxy secret and cron secret', () => {
  it('[NFR-SEC-07] direct API call without proxy secret is rejected', async () => {
    expect(await get('/test/ip')).toEqual(rejected);
    expect(await get('/test/ip', { 'x-proxy-secret': 'wrong' })).toEqual(rejected);
    expect(await get('/test/ip', { 'x-proxy-secret': `${PROXY_SECRET}x` })).toEqual(rejected);
    // The cron secret opens internal routes only.
    expect(await get('/test/ip', { authorization: `Bearer ${CRON_SECRET}` })).toEqual(rejected);
    expect(await get('/test/ip', { 'x-proxy-secret': PROXY_SECRET })).toEqual({
      status: 200,
      body: { ip: null },
    });
  });

  it('[NFR-SEC-07] internal routes require the cron secret', async () => {
    expect(await get('/internal/test')).toEqual(rejected);
    // Through the front proxy, a visitor's request carries the proxy secret: not enough.
    expect(await get('/internal/test', { 'x-proxy-secret': PROXY_SECRET })).toEqual(rejected);
    expect(await get('/internal/test', { authorization: `Bearer ${PROXY_SECRET}` })).toEqual(
      rejected,
    );
    expect(await get('/internal/test', { authorization: CRON_SECRET })).toEqual(rejected);
    // Express matches routes regardless of case: the check must too.
    expect(await get('/INTERNAL/test', { 'x-proxy-secret': PROXY_SECRET })).toEqual(rejected);
    expect(await get('/internal/test', { authorization: `Bearer ${CRON_SECRET}` })).toEqual({
      status: 200,
      body: { ip: null },
    });
  });

  it('[NFR-SEC-03] client ip is trusted only with the proxy secret', async () => {
    expect(
      await get('/test/ip', { 'x-proxy-secret': PROXY_SECRET, 'x-client-ip': '203.0.113.7' }),
    ).toEqual({ status: 200, body: { ip: '203.0.113.7' } });
    expect(
      await get('/test/ip', { 'x-proxy-secret': PROXY_SECRET, 'x-client-ip': '2001:db8::1' }),
    ).toEqual({ status: 200, body: { ip: '2001:db8::1' } });
    // Not an address: ignored.
    expect(
      await get('/test/ip', {
        'x-proxy-secret': PROXY_SECRET,
        'x-client-ip': '203.0.113.7, 10.0.0.1',
      }),
    ).toEqual({ status: 200, body: { ip: null } });
    // Without the proxy secret (cron), a forged header is ignored.
    expect(
      await get('/internal/test', {
        authorization: `Bearer ${CRON_SECRET}`,
        'x-client-ip': '203.0.113.7',
      }),
    ).toEqual({ status: 200, body: { ip: null } });
    expect(
      await get('/internal/test', {
        authorization: `Bearer ${CRON_SECRET}`,
        'x-proxy-secret': 'forged',
        'x-client-ip': '203.0.113.7',
      }),
    ).toEqual({ status: 200, body: { ip: null } });
  });
});

const post = async (path: string, headers: Record<string, string> = {}) => {
  const response = await fetch(`${baseUrl}${path}`, { method: 'POST', headers });
  return { status: response.status, body: await response.json() };
};

/** Headers of a write sent by the app itself, through the proxy. */
const sameOrigin = {
  'x-proxy-secret': PROXY_SECRET,
  'x-requested-with': 'torii',
  origin: 'http://localhost:3000',
};

describe('CSRF and security headers', () => {
  it('[NFR-SEC-06] cross-origin write is rejected', async () => {
    expect(await post('/test/write', sameOrigin)).toEqual({ status: 200, body: { written: true } });
    // From another site: wrong Origin, or none.
    expect(await post('/test/write', { ...sameOrigin, origin: 'https://evil.example' })).toEqual(
      rejected,
    );
    expect(
      await post('/test/write', { ...sameOrigin, origin: 'http://localhost:3000.evil.example' }),
    ).toEqual(rejected);
    expect(await post('/test/write', { ...sameOrigin, origin: 'null' })).toEqual(rejected);
    const { origin: _origin, ...withoutOrigin } = sameOrigin;
    expect(await post('/test/write', withoutOrigin)).toEqual(rejected);
    // Without the custom header (a plain HTML form cannot set it), or with another value.
    const { 'x-requested-with': _header, ...withoutHeader } = sameOrigin;
    expect(await post('/test/write', withoutHeader)).toEqual(rejected);
    expect(
      await post('/test/write', { ...sameOrigin, 'x-requested-with': 'XMLHttpRequest' }),
    ).toEqual(rejected);
  });

  it('[NFR-SEC-06] reads and cron writes do not need the CSRF header', async () => {
    expect(await get('/test/ip', { 'x-proxy-secret': PROXY_SECRET })).toMatchObject({
      status: 200,
    });
    // The Vercel cron sends neither Origin nor the custom header: CronGuard protects /internal/*.
    expect(await post('/internal/write', { authorization: `Bearer ${CRON_SECRET}` })).toEqual({
      status: 200,
      body: { written: true },
    });
  });

  it('[NFR-SEC-06] security headers are present', async () => {
    for (const response of [
      await fetch(`${baseUrl}/test/ip`, { headers: { 'x-proxy-secret': PROXY_SECRET } }),
      await fetch(`${baseUrl}/test/ip`),
      await fetch(`${baseUrl}/missing`, { headers: { 'x-proxy-secret': PROXY_SECRET } }),
    ]) {
      expect(response.headers.get('content-security-policy')).toBe(
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      );
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(response.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
      expect(response.headers.get('permissions-policy')).toBe(PERMISSIONS_POLICY);
      expect(response.headers.get('x-powered-by')).toBeNull();
    }
  });
});
