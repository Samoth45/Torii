// V-04 §2 (detail): prepared statements when client connections outnumber server connections.
// 24 client connections (one per pool) run sequential prepared queries; if a client sees several
// backend pids, the pooler moved it between server connections.
import { client, requireEnv, errorSummary } from './lib.mjs';

const TX = requireEnv('V04_TRANSACTION_URL');
const CLIENTS = 24;
const ROUNDS = 40;

for (const prepare of [true, false]) {
  const pools = Array.from({ length: CLIENTS }, () => client(TX, { max: 1, prepare, max_pipeline: 1 }));
  const errors = new Map();
  const allPids = new Set();
  let moved = 0;
  let ok = 0;
  await Promise.all(pools.map(async (pg, c) => {
    const pids = new Set();
    for (let i = 0; i < ROUNDS; i++) {
      try {
        // Two distinct statements per round; pg_sleep makes transactions overlap.
        const [a] = await pg`select pg_backend_pid() as pid, ${c}::int as c, pg_sleep(0.01)`;
        const [b] = await pg`select ${i}::int + 1 as next, pg_backend_pid() as pid`;
        pids.add(a.pid); pids.add(b.pid); allPids.add(a.pid); allPids.add(b.pid); ok += 2;
      } catch (e) {
        const k = `${e.code}: ${e.message}`; errors.set(k, (errors.get(k) ?? 0) + 1);
      }
    }
    if (pids.size > 1) moved++;
  }));
  const [server] = await pools[0]`select count(*)::int as n from pg_stat_activity where usename = current_user and backend_type = 'client backend'`;
  console.log(`== prepare ${prepare}: ${ok} ok, ${[...errors.values()].reduce((a, b) => a + b, 0)} errors; ${allPids.size} distinct server pids; ${moved}/${CLIENTS} clients moved between server connections; postgres backends now ${server.n}`);
  for (const [k, n] of errors) console.log(`   ${n} x ${k}`);
  await Promise.all(pools.map((pg) => pg.end({ timeout: 5 })));
}
