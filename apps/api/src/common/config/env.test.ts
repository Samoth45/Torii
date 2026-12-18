import { describe, expect, it } from 'vitest';

import { InvalidEnvError, parseEnv } from './env.js';

const validEnv = {
  APP_ENV: 'dev',
  APP_ORIGIN: 'http://localhost:3000',
  DATABASE_URL: 'postgres://app_api:secret-api@localhost:54322/postgres',
  JOBS_DATABASE_URL: 'postgres://app_jobs:secret-jobs@localhost:54322/postgres',
  UPSTASH_REDIS_REST_URL: 'http://localhost:8079',
  UPSTASH_REDIS_REST_TOKEN: 'secret-token',
  REDIS_PREFIX: 'dev',
  PROXY_SECRET: 'secret-proxy-0123456789abcdef0123456789',
  CRON_SECRET: 'secret-cron-0123456789abcdef0123456789',
  RATE_LIMIT_SALT: 'rate-limit-salt-for-tests-0123456789ab',
  SOURCES_MODE: 'fixtures',
  IMAGE_PROXY_SECRET: 'image-proxy-secret-for-tests-0123456789',
  MANGADEX_USER_AGENT: 'Torii-test/0.1',
};

describe('environment', () => {
  it('[ADR-027] parses a complete environment, with port 4000 by default', () => {
    const config = parseEnv(validEnv);
    expect(config).toMatchObject({ ...validEnv, PORT: 4000 });
    expect(parseEnv({ ...validEnv, PORT: '8080' }).PORT).toBe(8080);
  });

  it('[ADR-027] refuses to start when a variable is missing or invalid, naming it without its value', () => {
    const { DATABASE_URL: _missing, ...withoutDatabase } = validEnv;
    const env = { ...withoutDatabase, APP_ENV: 'production', UPSTASH_REDIS_REST_TOKEN: '' };

    const run = () => parseEnv(env);

    expect(run).toThrow(InvalidEnvError);
    expect(run).toThrow(/APP_ENV, DATABASE_URL, UPSTASH_REDIS_REST_TOKEN/);
    try {
      run();
    } catch (error) {
      expect(String(error)).not.toMatch(/secret|production/);
    }
  });

  it('[ADR-024] accepts only a Sentry DSN of the EU region, and none in dev', () => {
    expect(parseEnv({ ...validEnv, SENTRY_DSN: '' }).SENTRY_DSN).toBeUndefined();
    const dsn = 'https://public@o1.ingest.de.sentry.io/2';
    expect(parseEnv({ ...validEnv, SENTRY_DSN: dsn }).SENTRY_DSN).toBe(dsn);
    expect(() =>
      parseEnv({ ...validEnv, SENTRY_DSN: 'https://public@o1.ingest.us.sentry.io/2' }),
    ).toThrow(/SENTRY_DSN/);
  });

  it('[ADR-027] refuses secrets shorter than 32 characters', () => {
    expect(() => parseEnv({ ...validEnv, PROXY_SECRET: 'short', CRON_SECRET: 'short' })).toThrow(
      /CRON_SECRET, PROXY_SECRET/,
    );
  });

  it('[ADR-027] accepts only postgres URLs for the databases', () => {
    expect(() => parseEnv({ ...validEnv, JOBS_DATABASE_URL: 'mysql://x@localhost/db' })).toThrow(
      /JOBS_DATABASE_URL/,
    );
  });

  it('[D-47] diagnostics token is optional, and at least 32 characters when set', () => {
    expect(parseEnv(validEnv).DIAGNOSTICS_TOKEN).toBeUndefined();
    expect(parseEnv({ ...validEnv, DIAGNOSTICS_TOKEN: '' }).DIAGNOSTICS_TOKEN).toBeUndefined();
    const token = 'diagnostics-token-0123456789abcdef0123';
    expect(parseEnv({ ...validEnv, DIAGNOSTICS_TOKEN: token }).DIAGNOSTICS_TOKEN).toBe(token);
    expect(() => parseEnv({ ...validEnv, DIAGNOSTICS_TOKEN: 'short' })).toThrow(
      /DIAGNOSTICS_TOKEN/,
    );
  });

  it('[D-45] cover signature secret is required, and at least 32 characters', () => {
    const { IMAGE_PROXY_SECRET: _absent, ...withoutSecret } = validEnv;
    expect(() => parseEnv(withoutSecret)).toThrow(/IMAGE_PROXY_SECRET/);
    expect(() => parseEnv({ ...validEnv, IMAGE_PROXY_SECRET: 'short' })).toThrow(
      /IMAGE_PROXY_SECRET/,
    );
  });

  it('[NFR-MAINT-02] sources mode is live or fixtures, and MangaDex user agent is optional only in CI', () => {
    expect(parseEnv(validEnv).SOURCES_MODE).toBe('fixtures');
    expect(() => parseEnv({ ...validEnv, SOURCES_MODE: 'recorded' })).toThrow(/SOURCES_MODE/);
    const { MANGADEX_USER_AGENT: _agent, ...withoutAgent } = validEnv;
    expect(() => parseEnv(withoutAgent)).toThrow(/MANGADEX_USER_AGENT/);
    expect(parseEnv({ ...withoutAgent, APP_ENV: 'ci' }).MANGADEX_USER_AGENT).toBeUndefined();
  });

  it('[ADR-029] Jikan is enabled by default and its instance is required only when called for real', () => {
    expect(parseEnv(validEnv).SOURCE_JIKAN).toBe('enabled');
    expect(parseEnv({ ...validEnv, SOURCE_JIKAN: 'disabled' }).SOURCE_JIKAN).toBe('disabled');
    expect(() => parseEnv({ ...validEnv, SOURCE_JIKAN: 'off' })).toThrow(/SOURCE_JIKAN/);
    const live = { ...validEnv, SOURCES_MODE: 'live', TMDB_API_TOKEN: 'tmdb-read-token' };
    expect(() => parseEnv(live)).toThrow(/JIKAN_BASE_URL/);
    expect(parseEnv({ ...live, SOURCE_JIKAN: 'disabled' }).JIKAN_BASE_URL).toBeUndefined();
    expect(parseEnv({ ...live, JIKAN_BASE_URL: 'https://api.tenrai.org/v1' }).JIKAN_BASE_URL).toBe(
      'https://api.tenrai.org/v1',
    );
    expect(() => parseEnv({ ...live, JIKAN_BASE_URL: 'http://api.tenrai.org/v1' })).toThrow(
      /JIKAN_BASE_URL/,
    );
  });

  it('[SRC-04] TMDB may be disabled, its token is required only for live calls', () => {
    expect(parseEnv(validEnv).SOURCE_TMDB).toBe('enabled');
    expect(parseEnv({ ...validEnv, SOURCE_TMDB: 'disabled' }).SOURCE_TMDB).toBe('disabled');
    expect(() => parseEnv({ ...validEnv, SOURCE_TMDB: 'off' })).toThrow(/SOURCE_TMDB/);
    const live = { ...validEnv, SOURCES_MODE: 'live', JIKAN_BASE_URL: 'https://api.tenrai.org/v1' };
    expect(() => parseEnv(live)).toThrow(/TMDB_API_TOKEN/);
    expect(() => parseEnv({ ...live, TMDB_API_TOKEN: '' })).toThrow(/TMDB_API_TOKEN/);
    expect(parseEnv({ ...live, SOURCE_TMDB: 'disabled' }).TMDB_API_TOKEN).toBeUndefined();
    expect(parseEnv({ ...live, TMDB_API_TOKEN: 'tmdb-read-token' }).TMDB_API_TOKEN).toBe(
      'tmdb-read-token',
    );
  });
});
