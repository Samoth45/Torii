// drizzle-kit (T-106, specs 2.10). `db:migrate` runs as the owner role (`postgres`): through the
// Supabase session pooler (port 5432) in GitHub Actions, the local Docker Postgres in development.
// Migrations are tracked in `drizzle.__drizzle_migrations`, never in `app` (D-42, V-04 § 5.3).
import { existsSync } from 'node:fs';

import { defineConfig } from 'drizzle-kit';

import { withSslMode } from './src/ssl.js';

// Local development reads the root .env (from .env.example); CI passes the variable itself.
const envFile = new URL('../../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

// TLS goes in the URL (`sslmode=require`): with a url, drizzle-kit ignores `dbCredentials.ssl`.
const configured = process.env['MIGRATION_DATABASE_URL'];
const url = configured ? withSslMode(configured) : '';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './drizzle',
  schemaFilter: ['app'],
  migrations: { schema: 'drizzle', table: '__drizzle_migrations' },
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
