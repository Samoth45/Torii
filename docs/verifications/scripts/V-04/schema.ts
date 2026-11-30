// V-04 throwaway schema: one table in the disposable schema v04_check.
import { pgSchema, integer, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const v04Check = pgSchema('v04_check');

export const migrationProbe = v04Check.table('migration_probe', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  userId: uuid('user_id'),
  note: text().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
