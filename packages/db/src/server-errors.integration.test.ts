import { eq } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDbClient } from './client.js';
import { serverErrors } from './schema/operations.js';
import { startTestDatabase } from './testing/postgres.js';
import type { TestDatabase } from './testing/postgres.js';

let database: TestDatabase;

beforeAll(async () => {
  database = await startTestDatabase();
});

afterAll(async () => {
  await database?.stop();
});

describe('server_errors', () => {
  it('[ADR-024] the API appends server errors and cannot read them back', async () => {
    const api = createDbClient({ kind: 'api', url: database.urlFor('app_api') });
    try {
      await api.db.insert(serverErrors).values({
        code: 'SOURCE_UNAVAILABLE',
        route: 'GET /api/works/:workId',
        httpStatus: 503,
        traceId: 'abc123',
        message: 'TimeoutError',
      });
      await expect(api.db.select().from(serverErrors)).rejects.toThrow();
    } finally {
      await api.close();
    }
  });

  it('[D-17] the cleanup role reads and purges server errors, the import role has no access', async () => {
    const jobs = createDbClient({ kind: 'jobs', url: database.urlFor('app_jobs') });
    try {
      const rows = await jobs.db.select().from(serverErrors);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows[0]?.occurredAt).toBeInstanceOf(Date);
      await jobs.db.delete(serverErrors).where(eq(serverErrors.code, 'SOURCE_UNAVAILABLE'));
      await expect(
        jobs.db.insert(serverErrors).values({ code: 'X', route: '-', httpStatus: 500 }),
      ).rejects.toThrow();
    } finally {
      await jobs.close();
    }
    const importer = postgres(database.urlFor('app_import'), { max: 1 });
    try {
      await expect(importer`select 1 from app.server_errors`).rejects.toThrow();
    } finally {
      await importer.end();
    }
  });
});
