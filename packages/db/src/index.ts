// packages/db (D-30): schema, client factory, Transaction adapter. No NestJS.
export * as schema from './schema/index.js';
export { connectionOptions, createDbClient, QUERY_TIMEOUT_SECONDS } from './client.js';
export type { Db, DbClient, DbClientKind, DbClientOptions, DbConnectionOptions } from './client.js';
export { DrizzleTransaction } from './transaction.js';
export type { DbTransaction } from './transaction.js';
export { MIGRATIONS_FOLDER, migrateDatabase } from './migrate.js';
export { sslFor, withSslMode } from './ssl.js';
export type { SslMode } from './ssl.js';
