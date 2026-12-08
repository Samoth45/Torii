// V-04 §4: run on a GitHub Actions runner. Compares the session pooler (IPv4) with the direct
// Supabase connection (db.<ref>.supabase.co). Derived values are masked in the public log.
import dns from 'node:dns/promises';
import { appendFileSync } from 'node:fs';
import { client, requireEnv, now, ms, errorSummary } from './lib.mjs';

const session = new URL(requireEnv('V04_SESSION_URL'));
const ref = session.username.split('.')[1];
const password = decodeURIComponent(session.password);
const directHost = `db.${ref}.supabase.co`;
for (const secret of [ref, directHost, password, session.password]) console.log(`::add-mask::${secret}`);

const direct = new URL(session.href);
direct.username = 'postgres';
direct.hostname = directHost;
direct.port = '5432';
// Make the direct URL available to later steps (masked).
if (process.env.GITHUB_ENV) {
  console.log(`::add-mask::${direct.href}`);
  appendFileSync(process.env.GITHUB_ENV, `V04_DIRECT_URL=${direct.href}\n`);
}

async function resolve(label, host) {
  const out = { label };
  for (const [family, fn] of [['A (IPv4)', dns.resolve4], ['AAAA (IPv6)', dns.resolve6]]) {
    try { out[family] = (await fn(host)).length; } catch (e) { out[family] = e.code; }
  }
  console.log('DNS', JSON.stringify(out));
}

async function tryConnect(label, url, options = {}) {
  const pg = client(url, { max: 1, connect_timeout: 10, ...options });
  const t0 = now();
  try {
    const [r] = await pg`select current_setting('server_version') as v, pg_backend_pid() as pid`;
    console.log(`CONNECT ${label}: OK in ${ms(t0).toFixed(0)} ms (Postgres ${r.v})`);
  } catch (e) {
    console.log(`CONNECT ${label}: FAILED after ${ms(t0).toFixed(0)} ms`, JSON.stringify(errorSummary(e)));
  } finally {
    await pg.end({ timeout: 2 }).catch(() => {});
  }
}

await resolve('session pooler host', session.hostname);
await resolve('direct host', directHost);
await tryConnect('session pooler (port 5432)', session.href);
await tryConnect('direct connection (port 5432)', direct.href);
