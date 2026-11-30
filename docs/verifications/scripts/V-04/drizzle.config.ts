// V-04 throwaway drizzle-kit config. The URL comes from the environment only.
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './schema.ts',
  out: './migrations',
  schemaFilter: ['v04_check'],
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
    ssl: 'require',
  },
  // Keep drizzle-kit's bookkeeping inside the disposable schema (default would be drizzle.__drizzle_migrations).
  migrations: { schema: 'v04_check', table: '__drizzle_migrations' },
});
