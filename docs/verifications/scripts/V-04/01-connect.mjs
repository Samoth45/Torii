// V-04 §1: basic connection through Supavisor, transaction mode (6543) and session mode (5432).
import { drizzle } from 'drizzle-orm/postgres-js';
import { sql } from 'drizzle-orm';
import { client, requireEnv, maskUrl, now, ms, errorSummary } from './lib.mjs';

const targets = [
  ['transaction', requireEnv('V04_TRANSACTION_URL'), { prepare: false }],
  ['session', requireEnv('V04_SESSION_URL'), {}],
];

for (const [mode, url, options] of targets) {
  console.log(`\n== ${mode} mode — ${maskUrl(url)} — options ${JSON.stringify(options)}`);
  const pg = client(url, { max: 1, ...options });
  const db = drizzle(pg);
  try {
    const t0 = now();
    const [info] = await db.execute(sql`
      select version() as version,
             current_setting('server_version') as server_version,
             current_user as current_user,
             current_setting('max_connections') as max_connections,
             current_setting('TimeZone') as time_zone,
             (select setting from pg_settings where name = 'ssl') as ssl,
             pg_backend_pid() as backend_pid`);
    console.log(`first query (incl. connect): ${ms(t0).toFixed(1)} ms`);
    console.log(info);
    const [ssl] = await db.execute(sql`select ssl, version as tls_version from pg_stat_ssl where pid = pg_backend_pid()`);
    console.log('pg_stat_ssl:', ssl);
    const rows = await db.execute(sql`select ${'x'}::text as param, ${42}::int as n`);
    console.log('parameterised query:', rows[0]);
  } catch (e) {
    console.log('ERROR', errorSummary(e));
  } finally {
    await pg.end();
  }
}
