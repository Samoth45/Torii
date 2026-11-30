// V-04 §3: set_config('app.user_id', …, true) through Supavisor transaction mode does not leak.
//
// Setup: schema v04_check with v04_check.current_app_user(), a copy of app.current_app_user() (specs 2.3).
// Several independent pools (as several Vercel instances would have) open more client connections
// than the pooler has server connections (default pool size 15 on the Free plan), so the pooler must
// hand the same server connection (same pg_backend_pid) to transactions of different users.
//
// For each transaction we check:
//   - the value read by v04_check.current_app_user() equals the user_id set in that transaction,
//     before and after a random sleep that makes transactions overlap;
//   - a transaction (or a bare query) that does not call set_config reads NULL, even on a server
//     connection that previously served a user;
//   - the same holds after a rolled-back transaction.
// Negative control: set_config(…, false) (session scope) on a separate GUC name is expected to leak.
import { randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/postgres-js';
import { sql } from 'drizzle-orm';
import { client, requireEnv } from './lib.mjs';

const TX = requireEnv('V04_TRANSACTION_URL');
const POOLS = 4;
const MAX_PER_POOL = 5; // 20 client connections in total, below the 200 pooler clients limit
const CONCURRENT = 20; // concurrent transactions per wave
const WAVES = 10;

const admin = client(TX, { max: 1, prepare: false, max_pipeline: 1 });
await admin.unsafe(`
  create schema if not exists v04_check;
  create or replace function v04_check.current_app_user() returns uuid
    language sql stable
    as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
`);

const pools = Array.from({ length: POOLS }, () => client(TX, { max: MAX_PER_POOL, prepare: false, max_pipeline: 1 }));
const dbs = pools.map((pg) => drizzle(pg));

const failures = [];
const pidUsers = new Map(); // backend pid -> set of user ids it served
const pidSeq = new Map(); // backend pid -> ordered list of [kind, user]
let txCount = 0;
let anonCount = 0;
let rollbackCount = 0;
let reusedAfterOtherUser = 0;

function remember(pid, kind, user) {
  if (!pidUsers.has(pid)) pidUsers.set(pid, new Set());
  if (user) pidUsers.get(pid).add(user);
  if (!pidSeq.has(pid)) pidSeq.set(pid, []);
  const seq = pidSeq.get(pid);
  if (seq.length && seq[seq.length - 1][1] && seq[seq.length - 1][1] !== user) reusedAfterOtherUser++;
  seq.push([kind, user]);
}

async function userTransaction(db, userId) {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    const [a] = await tx.execute(sql`select v04_check.current_app_user()::text as u, pg_backend_pid() as pid`);
    await tx.execute(sql`select pg_sleep(${Math.random() * 0.05})`);
    const [b] = await tx.execute(sql`select v04_check.current_app_user()::text as u, pg_backend_pid() as pid`);
    if (a.u !== userId || b.u !== userId) failures.push({ kind: 'wrong-user', expected: userId, got: [a.u, b.u], pid: a.pid });
    if (a.pid !== b.pid) failures.push({ kind: 'pid-changed-inside-tx', pids: [a.pid, b.pid] });
    remember(a.pid, 'user', userId);
  });
  txCount++;
}

async function anonymousTransaction(db) {
  await db.transaction(async (tx) => {
    const [r] = await tx.execute(sql`select v04_check.current_app_user()::text as u, current_setting('app.user_id', true) as raw, pg_backend_pid() as pid`);
    if (r.u !== null) failures.push({ kind: 'leak-into-anonymous-tx', got: r.u, raw: r.raw, pid: r.pid });
    remember(r.pid, 'anon', null);
  });
  anonCount++;
}

async function bareQuery(db) {
  const [r] = await db.execute(sql`select v04_check.current_app_user()::text as u, pg_backend_pid() as pid`);
  if (r.u !== null) failures.push({ kind: 'leak-into-bare-query', got: r.u, pid: r.pid });
  remember(r.pid, 'bare', null);
  anonCount++;
}

async function rolledBackTransaction(db, userId) {
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
      const [r] = await tx.execute(sql`select pg_backend_pid() as pid`);
      remember(r.pid, 'rollback', userId);
      throw new Error('rollback on purpose');
    });
  } catch (e) {
    if (e.message !== 'rollback on purpose') throw e;
  }
  rollbackCount++;
}

const started = Date.now();
for (let w = 0; w < WAVES; w++) {
  const jobs = [];
  for (let i = 0; i < CONCURRENT; i++) {
    const db = dbs[i % POOLS];
    const r = Math.random();
    if (r < 0.6) jobs.push(userTransaction(db, randomUUID()));
    else if (r < 0.75) jobs.push(rolledBackTransaction(db, randomUUID()));
    else if (r < 0.9) jobs.push(anonymousTransaction(db));
    else jobs.push(bareQuery(db));
  }
  const settled = await Promise.allSettled(jobs);
  for (const s of settled) if (s.status === 'rejected') failures.push({ kind: 'error', message: s.reason?.message, code: s.reason?.code });
}
const seconds = (Date.now() - started) / 1000;

const sharedPids = [...pidUsers.values()].filter((s) => s.size > 1).length;
const maxUsersOnOnePid = Math.max(...[...pidUsers.values()].map((s) => s.size));
console.log(JSON.stringify({
  pools: POOLS, maxPerPool: MAX_PER_POOL, concurrent: CONCURRENT, waves: WAVES, seconds,
  userTransactions: txCount, rolledBack: rollbackCount, anonymousChecks: anonCount,
  distinctServerPids: pidUsers.size, serverPidsThatServedSeveralUsers: sharedPids, maxUsersOnOnePid,
  pidHandOversToAnotherTxAfterAUser: reusedAfterOtherUser,
  failures: failures.length,
}, null, 2));
if (failures.length) console.log('FAILURES', failures.slice(0, 10));

// Negative control: a session-scoped set_config does survive the transaction on the server connection.
{
  const probe = drizzle(pools[0]);
  const leaked = [];
  for (let i = 0; i < 20; i++) {
    const marker = `probe-${i}`;
    await probe.transaction(async (tx) => {
      await tx.execute(sql`select set_config('v04.leak_probe', ${marker}, false)`);
    });
    const [r] = await probe.execute(sql`select current_setting('v04.leak_probe', true) as v, pg_backend_pid() as pid`);
    if (r.v) leaked.push(r.v);
  }
  console.log(`negative control (is_local = false on v04.leak_probe): value seen by a later query ${leaked.length}/20 times, e.g. ${leaked.slice(0, 3).join(', ')}`);
}

await Promise.all(pools.map((pg) => pg.end({ timeout: 5 })));
await admin.end({ timeout: 5 });
process.exit(failures.length ? 1 : 0);
