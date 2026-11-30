// V-04 §2: transaction mode (6543) with prepared statements on and off, pipelining, TLS modes.
import { drizzle } from 'drizzle-orm/postgres-js';
import { sql } from 'drizzle-orm';
import { client, requireEnv, now, ms, errorSummary } from './lib.mjs';

const TX = requireEnv('V04_TRANSACTION_URL');

// Several independent clients, each running the same parameterised query many times.
// With pooled server connections shared between clients, a statement prepared by one
// client on a server connection is unknown (or already exists) on the next one.
async function workload(label, options, { clients = 4, rounds = 20 } = {}) {
  const pools = Array.from({ length: clients }, () => client(TX, { max: 2, ...options }));
  const errors = new Map();
  let ok = 0;
  const t0 = now();
  await Promise.all(
    pools.map(async (pg, c) => {
      const db = drizzle(pg);
      for (let i = 0; i < rounds; i++) {
        try {
          await Promise.all([
            db.execute(sql`select ${c}::int as c, ${i}::int as i, pg_backend_pid() as pid`),
            db.execute(sql`select count(*)::int as n from pg_class where relkind = ${'r'}`),
          ]);
          ok += 2;
        } catch (e) {
          const key = `${e.code ?? e.name}: ${e.message}`;
          errors.set(key, (errors.get(key) ?? 0) + 1);
        }
      }
    }),
  );
  await Promise.all(pools.map((pg) => pg.end({ timeout: 5 })));
  console.log(`\n== ${label} ${JSON.stringify(options)}: ${ok} ok, ${[...errors.values()].reduce((a, b) => a + b, 0)} errors, ${ms(t0).toFixed(0)} ms`);
  for (const [k, n] of errors) console.log(`  ${n} x ${k}`);
}

await workload('prepare false', { prepare: false });
await workload('prepare true (driver default)', { prepare: true });
await workload('prepare true, max_pipeline 1', { prepare: true, max_pipeline: 1 });

// Pipelining: 200 queries in flight on a single connection (default max_pipeline 100).
for (const max_pipeline of [100, 1]) {
  const pg = client(TX, { max: 1, prepare: false, max_pipeline, query_timeout: 10 });
  const t0 = now();
  const results = await Promise.allSettled(Array.from({ length: 200 }, (_, i) => pg`select ${i}::int as i`));
  const failed = results.filter((r) => r.status === 'rejected');
  console.log(`\n== pipelining, prepare false, max_pipeline ${max_pipeline}: ${results.length - failed.length} ok, ${failed.length} failed, ${ms(t0).toFixed(0)} ms`);
  if (failed.length) console.log('  first error', errorSummary(failed[0].reason));
  await pg.end({ timeout: 5 });
}

// TLS between client and pooler.
for (const ssl of [false, 'require', 'verify-full']) {
  const pg = client(TX, { max: 1, prepare: false, ssl });
  try {
    const [r] = await pg`select 1 as one`;
    console.log(`\n== ssl ${JSON.stringify(ssl)}: connected (${JSON.stringify(r)})`);
  } catch (e) {
    console.log(`\n== ssl ${JSON.stringify(ssl)}: FAILED`, errorSummary(e));
  } finally {
    await pg.end({ timeout: 5 });
  }
}
