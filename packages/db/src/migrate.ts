// Applies the migrations of `drizzle/` (tests, local tools). In CI, `drizzle-kit migrate` applies
// the same files with the same tracking table (drizzle.config.ts).
import { fileURLToPath } from 'node:url';

import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

import { sslFor } from './ssl.js';

export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../drizzle', import.meta.url));

/** `url` is the owner role (`postgres`). */
export const migrateDatabase = async (url: string): Promise<void> => {
  const client = postgres(url, { max: 1, ssl: sslFor(url), onnotice: () => {} });
  try {
    await migrate(drizzle(client), {
      migrationsFolder: MIGRATIONS_FOLDER,
      migrationsSchema: 'drizzle',
      migrationsTable: '__drizzle_migrations',
    });
  } finally {
    await client.end({ timeout: 5 });
  }
};
