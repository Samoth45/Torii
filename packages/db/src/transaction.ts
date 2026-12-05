// Adapter of the `Transaction` port (ADR-027, specs 2.9): every query on user data runs in a
// transaction that starts with `set_config('app.user_id', …, true)`. The setting is local to the
// transaction, so it never leaks to the next one on a pooled connection (V-04 § 4).
// The port itself is declared by the use cases (apps/api); this class matches it structurally.
import { sql } from 'drizzle-orm';

import type { Db } from './client.js';

export type DbTransaction = Parameters<Parameters<Db['transaction']>[0]>[0];

export class DrizzleTransaction {
  constructor(private readonly db: Db) {}

  /** Runs `work` as `userId`: committed if it resolves, rolled back if it throws. */
  run<T>(userId: string, work: (tx: DbTransaction) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
      return work(tx);
    });
  }
}
