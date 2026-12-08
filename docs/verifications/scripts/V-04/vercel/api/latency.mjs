// V-04 §5: throwaway Vercel function (region cdg1). Measures, against the Supabase transaction
// pooler (port 6543): the time to open a new connection, and the latency of `select 1` on a
// pooled client kept across invocations (as the API would). Guarded by a random token.
import postgres from 'postgres';

const moduleLoadedAt = Date.now();
let invocations = 0;
let pool; // reused across warm invocations of this instance

const options = { ssl: 'require', prepare: false, max_pipeline: 1, connect_timeout: 10, query_timeout: 10, onnotice: () => {} };
const t = () => performance.now();
const r1 = (x) => Math.round(x * 10) / 10;

export async function GET(request) {
  if (request.headers.get('x-v04-token') !== process.env.V04_PROBE_TOKEN) {
    return new Response('forbidden', { status: 403 });
  }
  const started = t();
  invocations++;
  const cold = invocations === 1;

  // 1. Pooled client (max 5, as in specs 2.10): first call on a cold instance includes the connection.
  let poolCreated = false;
  if (!pool) { pool = postgres(process.env.V04_TRANSACTION_URL, { ...options, max: 5 }); poolCreated = true; }
  const p0 = t();
  await pool`select 1`;
  const pooledSelect1Ms = t() - p0;

  // 2. A fresh connection: open (TLS + auth through Supavisor) + first `select 1`, then a second `select 1`.
  const fresh = postgres(process.env.V04_TRANSACTION_URL, { ...options, max: 1 });
  const f0 = t();
  await fresh`select 1`;
  const freshFirstMs = t() - f0;
  const f1 = t();
  await fresh`select 1`;
  const freshSecondMs = t() - f1;
  await fresh.end({ timeout: 2 });

  return Response.json({
    region: process.env.VERCEL_REGION ?? null,
    node: process.version,
    cold,
    invocations,
    poolCreated,
    msSinceModuleLoad: Date.now() - moduleLoadedAt,
    pooledSelect1Ms: r1(pooledSelect1Ms),
    freshConnectionFirstSelect1Ms: r1(freshFirstMs),
    freshConnectionSecondSelect1Ms: r1(freshSecondMs),
    connectionOpenMs: r1(freshFirstMs - freshSecondMs),
    handlerMs: r1(t() - started),
  });
}
