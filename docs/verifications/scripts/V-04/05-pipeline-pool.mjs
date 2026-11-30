// V-04 §2 (detail): does a max:5 pool pipeline (and hang) when the API runs a few queries concurrently?
import { client, requireEnv, now, ms } from './lib.mjs';

const TX = requireEnv('V04_TRANSACTION_URL');

for (const [n, max_pipeline] of [[3, 100], [5, 100], [6, 100], [10, 100], [10, 1]]) {
  const pg = client(TX, { max: 5, prepare: false, max_pipeline, query_timeout: 8, cancel_timeout: 2 });
  const t0 = now();
  const results = await Promise.allSettled(Array.from({ length: n }, (_, i) => pg`select ${i}::int as i, pg_sleep(0.05)`));
  const failed = results.filter((r) => r.status === 'rejected').length;
  console.log(`max 5, max_pipeline ${max_pipeline}, ${n} concurrent queries on a cold pool: ${n - failed} ok, ${failed} failed, ${ms(t0).toFixed(0)} ms`);
  // Same burst again on the now-warm pool.
  const t1 = now();
  const again = await Promise.allSettled(Array.from({ length: n }, (_, i) => pg`select ${i}::int as i, pg_sleep(0.05)`));
  const failed2 = again.filter((r) => r.status === 'rejected').length;
  console.log(`   warm pool: ${n - failed2} ok, ${failed2} failed, ${ms(t1).toFixed(0)} ms`);
  await pg.end({ timeout: 2 });
}
