import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadRootEnv } from './load-root-env';

describe('loadRootEnv', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'torii-env-'));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  it('[D-46] loads the dotenv file of the repo root, values with spaces included', () => {
    vi.stubEnv('TORII_TEST_AGENT', undefined);
    writeFileSync(join(dir, '.env'), 'TORII_TEST_AGENT=Torii-dev/0.1 (local development)\n');

    expect(loadRootEnv(join(dir, '.env'))).toBe(true);
    expect(process.env['TORII_TEST_AGENT']).toBe('Torii-dev/0.1 (local development)');
  });

  it('[D-46] never overrides a variable already set', () => {
    vi.stubEnv('TORII_TEST_ORIGIN', 'http://from-shell');
    writeFileSync(join(dir, '.env'), 'TORII_TEST_ORIGIN=http://from-file\n');

    loadRootEnv(join(dir, '.env'));
    expect(process.env['TORII_TEST_ORIGIN']).toBe('http://from-shell');
  });

  it('[D-46] does nothing without a file (CI, Vercel)', () => {
    expect(loadRootEnv(join(dir, '.env'))).toBe(false);
  });
});
