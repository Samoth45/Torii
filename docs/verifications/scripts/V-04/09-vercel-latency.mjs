// V-04 §5: calls the throwaway Vercel function (cdg1) right after a deployment until the new
// instance answers its first (cold) invocation, then 50 warm calls, and summarises the
// server-side timings it reports. Calls served by the previous deployment's instance (the
// production alias can still point to it for a few seconds) are discarded.
// Usage: V04_FUNCTION_URL=… V04_PROBE_TOKEN=… node 09-vercel-latency.mjs
import { requireEnv, stats, round } from './lib.mjs';

const url = requireEnv('V04_FUNCTION_URL');
const token = requireEnv('V04_PROBE_TOKEN');
const WARM_CALLS = 50;

async function call() {
  const t0 = performance.now();
  const res = await fetch(url, { headers: { 'x-v04-token': token } });
  const clientMs = performance.now() - t0;
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${res.url}: ${(await res.text()).slice(0, 120)}`);
  return { ...(await res.json()), clientRoundTripMs: round(clientMs) };
}

let cold;
let discarded = 0;
for (let i = 0; i < 100 && !cold; i++) {
  const r = await call();
  if (r.cold) cold = r;
  else discarded++;
}
if (!cold) throw new Error('no cold invocation seen in 100 calls');
console.log(`cold call (after ${discarded} calls served by the previous instance):`, JSON.stringify(cold));

const warm = [];
for (let i = 0; i < WARM_CALLS; i++) warm.push(await call());
const pick = (k) => warm.map((w) => w[k]);
console.log(JSON.stringify({
  warmCalls: warm.length,
  regions: [...new Set(pick('region'))],
  instancesStartedDuringWarmCalls: warm.filter((w) => w.cold).length,
  pooledSelect1Ms: stats(pick('pooledSelect1Ms')),
  connectionOpenMs: stats(pick('connectionOpenMs')),
  freshConnectionFirstSelect1Ms: stats(pick('freshConnectionFirstSelect1Ms')),
  clientRoundTripMs: stats(pick('clientRoundTripMs')),
}, null, 2));
