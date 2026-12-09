import { createDbClient } from '@torii/db';
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { IMPORT_STATEMENT_TIMEOUT, importTransaction } from './import-transaction.js';

let database: TestDatabase;
let admin: postgres.Sql;

beforeAll(async () => {
  database = await startTestDatabase();
  admin = postgres(database.url, { max: 1, onnotice: () => {} });
  // A short server bound, like the default that cut the first staging run.
  await admin`alter role app_import set statement_timeout = '1s'`;
});

afterAll(async () => {
  await admin?.end();
  await database?.stop();
});

describe('import transactions', () => {
  it('[D-29] an import transaction sets its own statement timeout, for itself only', async () => {
    const client = createDbClient({ kind: 'import', url: database.urlFor('app_import') });
    try {
      const timeout = async (run: (query: ReturnType<typeof sql>) => Promise<unknown>) =>
        (
          (await run(sql`select current_setting('statement_timeout') as value`)) as {
            value: string;
          }[]
        )[0]?.value;
      expect(
        await importTransaction(client.db, (tx) => timeout((query) => tx.execute(query))),
      ).toBe(IMPORT_STATEMENT_TIMEOUT);
      // A statement longer than the server bound goes through inside the transaction.
      await importTransaction(client.db, (tx) => tx.execute(sql`select pg_sleep(1.5)`));
      expect(await timeout((query) => client.db.execute(query))).toBe('1s');
    } finally {
      await client.close();
    }
  });
});
