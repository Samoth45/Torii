// Client factory (specs 2.10, D-42, V-04 § 7). The API reaches Postgres through the Supavisor
// pooler in transaction mode, which supports neither prepared statements nor pipelining.
import { drizzle } from 'drizzle-orm/postgres-js';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import * as schema from './schema/index.js';
import { sslFor } from './ssl.js';
import type { SslMode } from './ssl.js';

/** `api`: client `db` (app_api) · `jobs`: client `jobsDb` (app_jobs) · `import`: dataset import (app_import). */
export type DbClientKind = 'api' | 'jobs' | 'import';

/** Backstop when the pooler stops answering, in seconds (T-106). */
export const QUERY_TIMEOUT_SECONDS = 10;

export interface DbConnectionOptions {
  readonly prepare: boolean;
  readonly max_pipeline: number;
  readonly max: number;
  readonly query_timeout: number;
  readonly ssl: SslMode;
}

export interface DbClientOptions {
  readonly kind: DbClientKind;
  readonly url: string;
  /** Defaults to `'require'`, except for a database on this machine (`sslFor`). */
  readonly ssl?: SslMode;
  /** Import only: connections of the import pool (1 to 3, measured by T-302). */
  readonly max?: number;
}

export const connectionOptions = (options: DbClientOptions): DbConnectionOptions => {
  const ssl = options.ssl ?? sslFor(options.url);
  switch (options.kind) {
    case 'api':
      return { prepare: false, max_pipeline: 1, max: 5, query_timeout: QUERY_TIMEOUT_SECONDS, ssl };
    case 'jobs':
      // `/api/internal/cleanup` is sequential.
      return { prepare: false, max_pipeline: 1, max: 1, query_timeout: QUERY_TIMEOUT_SECONDS, ssl };
    case 'import':
      // Session pooler (port 5432): the connection is kept, prepared statements work.
      return {
        prepare: true,
        max_pipeline: 1,
        max: options.max ?? 1,
        query_timeout: 0,
        ssl,
      };
  }
};

export type Db = PostgresJsDatabase<typeof schema>;

export interface DbClient {
  readonly db: Db;
  close(): Promise<void>;
}

export const createDbClient = (options: DbClientOptions): DbClient => {
  const client = postgres(options.url, { ...connectionOptions(options), onnotice: () => {} });
  return {
    db: drizzle(client, { schema }),
    close: () => client.end({ timeout: 5 }),
  };
};
