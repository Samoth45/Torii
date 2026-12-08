// V-04 §2 (detail): are statements really named-prepared through Supavisor, and where does pipelining hang?
import { client, requireEnv, now, ms, errorSummary } from './lib.mjs';

const TX = requireEnv('V04_TRANSACTION_URL');

// 1. Which statement names does postgres.js send, and what does the server keep?
{
  const names = new Set();
  const pg = client(TX, {
    max: 1,
    prepare: true,
    debug: (_conn, query, _params, _types) => names.add(query.slice(0, 40)),
  });
  for (let i = 0; i < 5; i++) await pg`select ${i}::int as i`;
  // The pooler may hand a different server connection to each transaction: list what the
  // server we land on has prepared, several times.
  const seen = [];
  for (let i = 0; i < 5; i++) {
    const rows = await pg`select pg_backend_pid() as pid, (select count(*)::int from pg_prepared_statements) as prepared, (select array_agg(name) from pg_prepared_statements) as names`;
    seen.push(rows[0]);
  }
  console.log('== prepare true, max 1: queries sent', [...names]);
  console.log('   server side', seen);
  await pg.end({ timeout: 5 });
}

// 2. Prepared statements across many server connections: 10 clients x many rounds, sequential per client.
{
  const pools = Array.from({ length: 10 }, () => client(TX, { max: 1, prepare: true, max_pipeline: 1 }));
  const pids = new Set();
  const errors = new Map();
  let ok = 0;
  await Promise.all(pools.map(async (pg) => {
    for (let i = 0; i < 30; i++) {
      try {
        const [r] = await pg`select pg_backend_pid() as pid, ${i}::int as i`;
        pids.add(r.pid); ok++;
      } catch (e) {
        const k = `${e.code}: ${e.message}`; errors.set(k, (errors.get(k) ?? 0) + 1);
      }
    }
  }));
  console.log(`\n== prepare true, 10 clients x 30 queries: ${ok} ok, server pids seen ${pids.size}`, [...errors]);
  await Promise.all(pools.map((pg) => pg.end({ timeout: 5 })));
}

// 3. Pipelining depth that triggers the hang (single client connection, prepare false).
for (const n of [2, 5, 20, 100, 101, 150]) {
  const pg = client(TX, { max: 1, prepare: false, query_timeout: 8, cancel_timeout: 2 });
  const t0 = now();
  const results = await Promise.allSettled(Array.from({ length: n }, (_, i) => pg`select ${i}::int as i, pg_backend_pid() as pid`));
  const ok = results.filter((r) => r.status === 'fulfilled');
  const pids = new Set(ok.map((r) => r.value[0].pid));
  const failed = results.length - ok.length;
  console.log(`\n== pipelining ${n} queries: ${ok.length} ok, ${failed} failed, server pids ${pids.size}, ${ms(t0).toFixed(0)} ms`);
  if (failed) console.log('   ', errorSummary(results.find((r) => r.status === 'rejected').reason).code);
  await pg.end({ timeout: 2 });
}

// 4. Pipelining inside a transaction (what Drizzle does if a handler runs queries concurrently in a tx).
{
  const pg = client(TX, { max: 1, prepare: false, query_timeout: 8, cancel_timeout: 2 });
  try {
    const t0 = now();
    const r = await pg.begin((tx) => Array.from({ length: 150 }, (_, i) => tx`select ${i}::int as i`));
    console.log(`\n== pipelining 150 queries inside one transaction: ${r.length} ok, ${ms(t0).toFixed(0)} ms`);
  } catch (e) {
    console.log('\n== pipelining 150 queries inside one transaction: FAILED', errorSummary(e));
  }
  await pg.end({ timeout: 2 });
}
