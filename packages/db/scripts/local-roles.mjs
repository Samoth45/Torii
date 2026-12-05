// `pnpm --filter @torii/db db:local-roles` (T-106): after `db:migrate` on the local Docker Postgres,
// gives the application roles their development password (the role name), for DATABASE_URL and
// JOBS_DATABASE_URL of .env.example. Refuses any database that is not on this machine.
import { setLocalRolePasswords } from '../dist/testing/roles.js';
import { sslFor } from '../dist/ssl.js';

const url = process.env.MIGRATION_DATABASE_URL;
if (!url) throw new Error('MIGRATION_DATABASE_URL is not set');
if (sslFor(url) !== false) throw new Error('db:local-roles only runs on a local database');
await setLocalRolePasswords(url, false);
console.log('app_api, app_jobs, app_import: local passwords set');
