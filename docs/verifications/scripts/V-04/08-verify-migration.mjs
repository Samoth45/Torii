// V-04 §4: after drizzle-kit migrate, check what was created (session pooler).
import { client, requireEnv } from './lib.mjs';

const pg = client(requireEnv('V04_SESSION_URL'), { max: 1 });
try {
  const schemas = await pg`select nspname from pg_namespace where nspname in ('v04_check', 'drizzle') order by 1`;
  const tables = await pg`select table_schema, table_name from information_schema.tables where table_schema in ('v04_check', 'drizzle') order by 1, 2`;
  const applied = await pg`select id, hash, created_at from v04_check.__drizzle_migrations order by id`;
  const [row] = await pg`insert into v04_check.migration_probe (note) values ('inserted from GitHub Actions') returning id, created_at`;
  console.log(JSON.stringify({
    schemas: schemas.map((s) => s.nspname),
    tables: tables.map((t) => `${t.table_schema}.${t.table_name}`),
    appliedMigrations: applied.map((m) => ({ id: m.id, hash: m.hash.slice(0, 12), created_at: Number(m.created_at) })),
    insertedRow: row,
  }, null, 2));
} finally {
  await pg.end();
}
