import { describe, expect, it } from 'vitest';

import { connectionOptions } from './client.js';
import { sslFor, withSslMode } from './ssl.js';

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

  it('[D-42] api, jobs and import clients require TLS for every database not on this machine', () => {
    const remotes = [
      POOLER,
      `${POOLER}?sslmode=disable`,
      'postgresql://app_jobs.ref:secret@aws-1-eu-west-3.pooler.supabase.com:6543/postgres',
      'postgres://app_import:pw@10.0.0.5:5432/postgres',
    ];
    for (const url of remotes) {
      for (const kind of ['api', 'jobs', 'import'] as const) {
        expect(connectionOptions({ kind, url }).ssl, `${kind} ${url}`).toBe('require');
      }
    }
    const local = 'postgres://app_api:app_api@localhost:54322/postgres';
    expect(connectionOptions({ kind: 'api', url: local }).ssl).toBe(false);
  });

  it('[D-42] migration URL carries sslmode=require except for a database on this machine', () => {
    const session =
      'postgresql://postgres.ref:p%40ss@aws-1-eu-west-3.pooler.supabase.com:5432/postgres';
    expect(new URL(withSslMode(session)).searchParams.get('sslmode')).toBe('require');
    expect(new URL(withSslMode(`${session}?sslmode=disable`)).searchParams.get('sslmode')).toBe(
      'require',
    );
    expect(withSslMode(session)).toContain('postgres.ref:p%40ss@');
    const local = 'postgres://postgres:postgres@host.docker.internal:54322/postgres';
    expect(withSslMode(local)).toBe(local);
  });
});
