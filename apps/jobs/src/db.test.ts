// packages/db is usable from apps/jobs (T-106, D-30): the dataset import client (T-302).
import { connectionOptions } from '@torii/db';
import { describe, expect, it } from 'vitest';

const SESSION_POOLER =
  'postgresql://app_import.ref:secret@aws-1-eu-west-3.pooler.supabase.com:5432/postgres';

describe('database client for jobs', () => {
  it('[D-30] import client goes through the session pooler with TLS', () => {
    expect(connectionOptions({ kind: 'import', url: SESSION_POOLER, max: 2 })).toMatchObject({
      max: 2,
      ssl: 'require',
    });
  });
});
