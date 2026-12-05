// RLS through the Transaction adapter (specs 2.9). The probe table only exists in this test:
// the real user tables and their policies come with T-501.
import { randomUUID } from 'node:crypto';

import { eq, sql } from 'drizzle-orm';
import { integer, text, uuid } from 'drizzle-orm/pg-core';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDbClient } from './client.js';
import type { DbClient } from './client.js';
import { app } from './schema/index.js';
import { startTestDatabase } from './testing/postgres.js';
import type { TestDatabase } from './testing/postgres.js';
import { DrizzleTransaction } from './transaction.js';

const rlsProbes = app.table('rls_probes', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  userId: uuid('user_id').notNull(),
  label: text('label').notNull(),
});

const userA = randomUUID();
const userB = randomUUID();

let database: TestDatabase;
let api: DbClient;
let transaction: DrizzleTransaction;

beforeAll(async () => {
  database = await startTestDatabase();
  const admin = postgres(database.url, { max: 1, onnotice: () => {} });
  try {
    await admin.unsafe(`
      create table app.rls_probes (
        id integer primary key generated always as identity,
        user_id uuid not null,
        label text not null
      );
      alter table app.rls_probes enable row level security;
      alter table app.rls_probes force row level security;
      create policy owner on app.rls_probes to app_api
        using (user_id = app.current_app_user()) with check (user_id = app.current_app_user());
      create policy maintenance on app.rls_probes to app_jobs using (true) with check (true);
      grant select, insert, update, delete on app.rls_probes to app_api, app_jobs;
    `);
  } finally {
    await admin.end();
  }
  api = createDbClient({ kind: 'api', url: database.urlFor('app_api'), ssl: false });
  transaction = new DrizzleTransaction(api.db);
  await transaction.run(userA, (tx) => tx.insert(rlsProbes).values({ userId: userA, label: 'a' }));
  await transaction.run(userB, (tx) => tx.insert(rlsProbes).values({ userId: userB, label: 'b' }));
});

afterAll(async () => {
  await api?.close();
  await database?.stop();
});

const currentUser = async (run: (query: typeof sql) => Promise<{ u: string | null }[]>) =>
  (await run(sql))[0]?.u ?? null;

describe('Transaction adapter', () => {
  it('[NFR-SEC-02] app_api cannot read rows of another user', async () => {
    const rows = await transaction.run(userA, (tx) => tx.select().from(rlsProbes));
    expect(rows.map((r) => r.userId)).toEqual([userA]);
    const others = await transaction.run(userA, (tx) =>
      tx.select().from(rlsProbes).where(eq(rlsProbes.userId, userB)),
    );
    expect(others).toEqual([]);
  });

  it('[NFR-SEC-02] app_api cannot change or create rows of another user', async () => {
    const updated = await transaction.run(userA, (tx) =>
      tx.update(rlsProbes).set({ label: 'taken' }).where(eq(rlsProbes.userId, userB)).returning(),
    );
    expect(updated).toEqual([]);
    await expect(
      transaction.run(userA, (tx) => tx.insert(rlsProbes).values({ userId: userB, label: 'x' })),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
  });

  it('[NFR-SEC-02] app_api reads nothing outside a user transaction', async () => {
    expect(await api.db.select().from(rlsProbes)).toEqual([]);
  });

  it('[D-42] current_app_user is the user set in the transaction and null outside', async () => {
    const inside = await transaction.run(userA, (tx) =>
      currentUser((q) => tx.execute(q`select app.current_app_user()::text as u`)),
    );
    expect(inside).toBe(userA);
    const outside = await currentUser((q) =>
      api.db.execute(q`select app.current_app_user()::text as u`),
    );
    expect(outside).toBeNull();
    const anonymous = await api.db.transaction((tx) =>
      currentUser((q) => tx.execute(q`select app.current_app_user()::text as u`)),
    );
    expect(anonymous).toBeNull();
  });

  it('[ADR-027] transaction port rolls back on exception', async () => {
    const failure = new Error('rollback on purpose');
    await expect(
      transaction.run(userA, async (tx) => {
        await tx.insert(rlsProbes).values({ userId: userA, label: 'rolled back' });
        throw failure;
      }),
    ).rejects.toBe(failure);
    const rows = await transaction.run(userA, (tx) =>
      tx.select().from(rlsProbes).where(eq(rlsProbes.label, 'rolled back')),
    );
    expect(rows).toEqual([]);
  });

  it('[D-42] the user of a transaction never leaks to the next one on a connection', async () => {
    // V-04 § 4 (06-set-config-leak.mjs) with app_api: several pools, more transactions than
    // connections, so each connection serves several users, rolled back transactions included.
    const pools = Array.from({ length: 3 }, () =>
      createDbClient({ kind: 'api', url: database.urlFor('app_api'), ssl: false }),
    );
    const failures: string[] = [];
    try {
      for (let wave = 0; wave < 5; wave++) {
        await Promise.all(
          Array.from({ length: 20 }, async (_, i) => {
            const pool = pools[i % pools.length]!;
            const port = new DrizzleTransaction(pool.db);
            const user = randomUUID();
            if (i % 4 === 0) {
              const seen = await currentUser((q) =>
                pool.db.execute(q`select app.current_app_user()::text as u`),
              );
              if (seen !== null) failures.push(`bare query saw ${seen}`);
            } else if (i % 4 === 1) {
              await port
                .run(user, () => Promise.reject(new Error('rollback')))
                .catch(() => undefined);
            } else {
              const seen = await port.run(user, async (tx) => {
                await tx.execute(sql`select pg_sleep(${(i % 5) / 100})`);
                return currentUser((q) => tx.execute(q`select app.current_app_user()::text as u`));
              });
              if (seen !== user) failures.push(`expected ${user}, saw ${seen}`);
            }
          }),
        );
      }
    } finally {
      await Promise.all(pools.map((p) => p.close()));
    }
    expect(failures).toEqual([]);
  });
});
