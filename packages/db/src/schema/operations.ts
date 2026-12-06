// Operations tables (specs 2.7).
import { sql } from 'drizzle-orm';
import { bigint, index, integer, text, timestamp } from 'drizzle-orm/pg-core';

import { app } from './app.js';

/**
 * Unexpected server errors and source errors (ADR-024, NFR-RES-04, D-48), without personal data
 * (NFR-RGPD-08): a route template, never the real URL, and a filtered technical message.
 * Written by `app_api`, purged after 30 days by `app_jobs` (D-17).
 */
export const serverErrors = app.table(
  'server_errors',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    code: text('code').notNull(),
    route: text('route').notNull(),
    httpStatus: integer('http_status').notNull(),
    traceId: text('trace_id'),
    message: text('message'),
  },
  (table) => [index('server_errors_occurred_at_idx').on(table.occurredAt)],
);
