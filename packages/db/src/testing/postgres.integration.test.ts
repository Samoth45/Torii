import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { startTestDatabase } from './postgres.js';
import type { TestDatabase } from './postgres.js';

let database: TestDatabase;

beforeAll(async () => {
  database = await startTestDatabase();
});

afterAll(async () => {
  await database?.stop();
});

describe('test database', () => {
  it('[NFR-MAINT-02] starts a migrated Postgres 17 and runs a query', async () => {
    const sql = postgres(database.url, { max: 1 });
    try {
      const [row] = await sql<{ server_version: string }[]>`show server_version`;
      expect(row?.server_version).toMatch(/^17\./);
      const schemas = await sql`select 1 from pg_namespace where nspname = 'app'`;
      expect(schemas).toHaveLength(1);
    } finally {
      await sql.end();
    }
  });
});
