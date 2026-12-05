import { describe, expect, it } from 'vitest';

import { InvalidEnvError, parseServerEnv } from './env';

const devEnv = {
  APP_ENV: 'dev',
  API_ORIGIN: 'http://localhost:4000',
  PROXY_SECRET: 'secret-proxy-0123456789abcdef0123456789',
  IMAGE_PROXY_SECRET: 'secret-image-0123456789abcdef0123456789',
  MANGADEX_USER_AGENT: 'Torii-dev/0.1 (contact)',
};

describe('server environment', () => {
  it('[ADR-004] parses the variables of the proxy and the cover relay', () => {
    expect(parseServerEnv(devEnv)).toEqual(devEnv);
  });

  it('[ADR-004] refuses a missing or invalid variable, naming it without its value', () => {
    const { PROXY_SECRET: _missing, ...env } = devEnv;
    const run = () => parseServerEnv({ ...env, API_ORIGIN: 'secret-not-a-url' });

    expect(run).toThrow(InvalidEnvError);
    expect(run).toThrow(/API_ORIGIN, PROXY_SECRET/);
    expect(run).not.toThrow(/secret-not-a-url/);
  });

  it('[D-28] requires the protection bypass on staging and previews only', () => {
    const staging = { ...devEnv, APP_ENV: 'staging', API_ORIGIN: 'https://api.example.com' };

    expect(() => parseServerEnv(staging)).toThrow(/VERCEL_PROTECTION_BYPASS/);
    expect(() => parseServerEnv({ ...staging, APP_ENV: 'preview' })).toThrow(
      /VERCEL_PROTECTION_BYPASS/,
    );
    expect(parseServerEnv({ ...staging, VERCEL_PROTECTION_BYPASS: 'bypass-token' })).toMatchObject({
      VERCEL_PROTECTION_BYPASS: 'bypass-token',
    });
    expect(parseServerEnv({ ...staging, APP_ENV: 'prod' })).not.toHaveProperty(
      'VERCEL_PROTECTION_BYPASS',
    );
  });

  it('[D-45] requires the MangaDex user agent everywhere but in CI', () => {
    const { MANGADEX_USER_AGENT: _absent, ...withoutAgent } = devEnv;

    expect(() => parseServerEnv(withoutAgent)).toThrow(/MANGADEX_USER_AGENT/);
    expect(parseServerEnv({ ...withoutAgent, APP_ENV: 'ci' })).not.toHaveProperty(
      'MANGADEX_USER_AGENT',
    );
  });
});
