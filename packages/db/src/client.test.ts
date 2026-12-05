import { describe, expect, it } from 'vitest';

import { connectionOptions } from './client.js';
import { sslFor } from './ssl.js';

const POOLER = 'postgresql://app_api.ref:secret@aws-1-eu-west-3.pooler.supabase.com:6543/postgres';

describe('client options', () => {
  it('[D-42] api client follows the transaction pooler options of specs 2.10', () => {
    expect(connectionOptions({ kind: 'api', url: POOLER })).toEqual({
      prepare: false,
      max_pipeline: 1,
      max: 5,
      query_timeout: 10,
      ssl: 'require',
    });
  });

  it('[D-42] jobs client uses one connection with the same pooler options', () => {
    expect(connectionOptions({ kind: 'jobs', url: POOLER })).toMatchObject({
      prepare: false,
      max_pipeline: 1,
      max: 1,
      ssl: 'require',
    });
  });

  it('[D-42] TLS is required except for a database on this machine', () => {
    expect(sslFor(POOLER)).toBe('require');
    expect(sslFor('postgres://postgres:postgres@localhost:54322/postgres')).toBe(false);
    expect(sslFor('postgres://app_api:app_api@host.docker.internal:54322/postgres')).toBe(false);
    expect(sslFor('postgres://postgres:pw@db.example.org:5432/postgres')).toBe('require');
  });
});
