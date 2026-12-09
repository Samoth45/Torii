// Transactions of the weekly run (specs 6.5, T-302). Supabase cuts statements after a server
// default (the first staging run lost the apply step after about 2 minutes: the synonyms of the
// title search). Each transaction sets its own bound, for itself only (`set local`).
import { sql } from 'drizzle-orm';
import type { Db, DbTransaction } from '@torii/db';

/** Bound of one statement of the import: well above the measured steps, below the job timeout. */
export const IMPORT_STATEMENT_TIMEOUT = '15min';

export const importTransaction = <T>(db: Db, work: (tx: DbTransaction) => Promise<T>): Promise<T> =>
  db.transaction(async (tx) => {
    await tx.execute(sql.raw(`set local statement_timeout = '${IMPORT_STATEMENT_TIMEOUT}'`));
    return work(tx);
  });
