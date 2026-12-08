import { describe, expect, it } from 'vitest';

import { InvalidEnvError, parseEnv } from './env.js';

const valid = {
  IMPORT_DATABASE_URL: 'postgresql://app_import.ref:secret@pooler.example.com:5432/postgres',
  JOBS_USER_AGENT: 'Torii-test/0.1 (tests)',
  TMDB_MAPPING_ANIME_LISTS: 'enabled',
  GITHUB_TOKEN: '',
};

describe('jobs environment', () => {
  it('[D-42] the weekly run refuses to start without its variables, naming them only', () => {
    expect(parseEnv(valid)).toEqual({ ...valid, GITHUB_TOKEN: undefined });
    let error: unknown;
    try {
      parseEnv({ ...valid, IMPORT_DATABASE_URL: 'https://x', TMDB_MAPPING_ANIME_LISTS: 'yes' });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(InvalidEnvError);
    expect((error as InvalidEnvError).variables).toEqual([
      'IMPORT_DATABASE_URL',
      'TMDB_MAPPING_ANIME_LISTS',
    ]);
    expect((error as Error).message).not.toContain('https://x');
  });
});
