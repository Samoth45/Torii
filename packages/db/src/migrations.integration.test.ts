import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { MIGRATIONS_FOLDER, migrateDatabase } from './migrate.js';
import { startTestDatabase } from './testing/postgres.js';
import type { TestDatabase } from './testing/postgres.js';

const journal = JSON.parse(
  readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
) as { entries: unknown[] };

let database: TestDatabase;
let admin: postgres.Sql;

beforeAll(async () => {
  database = await startTestDatabase();
  admin = postgres(database.url, { max: 1 });
});

afterAll(async () => {
  await admin?.end();
  await database?.stop();
});

describe('migrations', () => {
  it('[D-42] migrations are tracked in drizzle.__drizzle_migrations, not in app', async () => {
    const tables = await admin<{ schema: string }[]>`
      select table_schema as schema from information_schema.tables
      where table_name = '__drizzle_migrations'`;
    expect(tables.map((t) => t.schema)).toEqual(['drizzle']);
    const [applied] = await admin<{ count: number }[]>`
      select count(*)::int as count from drizzle.__drizzle_migrations`;
    expect(applied?.count).toBeGreaterThanOrEqual(2);
  });

  it('[ADR-012] migrations applied again change nothing', async () => {
    await migrateDatabase(database.url);
    const [applied] = await admin<{ count: number }[]>`
      select count(*)::int as count from drizzle.__drizzle_migrations`;
    expect(applied?.count).toBe(journal.entries.length);
  });

  it('[NFR-SEC-02] anon and authenticated have no privilege on public, app and drizzle', async () => {
    const rows = await admin<{ role: string; schema: string; usage: boolean; create: boolean }[]>`
      select r as role, s as schema,
        has_schema_privilege(r, s, 'USAGE') as usage, has_schema_privilege(r, s, 'CREATE') as create
      from unnest(array['anon', 'authenticated']) r, unnest(array['public', 'app', 'drizzle']) s`;
    expect(rows).toHaveLength(6);
    for (const row of rows)
      expect(row, `${row.role} on ${row.schema}`).toMatchObject({ usage: false, create: false });
  });

  it('[ADR-005] application roles log in, never bypass RLS and cannot reach drizzle', async () => {
    const roles = await admin<
      { name: string; login: boolean; bypass: boolean; superuser: boolean }[]
    >`
      select rolname as name, rolcanlogin as login, rolbypassrls as bypass, rolsuper as superuser
      from pg_roles where rolname in ('app_api', 'app_jobs', 'app_import') order by rolname`;
    expect(roles).toEqual([
      { name: 'app_api', login: true, bypass: false, superuser: false },
      { name: 'app_import', login: true, bypass: false, superuser: false },
      { name: 'app_jobs', login: true, bypass: false, superuser: false },
    ]);
    const privileges = await admin<
      { role: string; drizzle: boolean; app: boolean; create: boolean }[]
    >`
      select r as role, has_schema_privilege(r, 'drizzle', 'USAGE') as drizzle,
        has_schema_privilege(r, 'app', 'USAGE') as app, has_schema_privilege(r, 'app', 'CREATE') as create
      from unnest(array['app_api', 'app_jobs', 'app_import']) r`;
    for (const row of privileges)
      expect(row).toMatchObject({ drizzle: false, app: true, create: false });
  });

  it('[DISC-01] normalize removes accents and case, for a text and each element of a list', async () => {
    const api = postgres(database.urlFor('app_api'), { max: 1 });
    try {
      const [row] = await api<{ one: string; many: string[] }[]>`
        select app.normalize('Shingeki no Kyôjin ÉTÉ') as one,
          app.normalize_array(array['Studio Ghibli', 'Madhouse Çà']) as many`;
      expect(row).toEqual({
        one: 'shingeki no kyojin ete',
        many: ['studio ghibli', 'madhouse ca'],
      });
    } finally {
      await api.end();
    }
  });
});
