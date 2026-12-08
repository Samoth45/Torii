// T-109 (ADR-022, V-06 § 3.1): throwaway Vercel function in cdg1. Measures, against the Upstash
// database (REST API, as the API calls it): the DNS path of the REST hostname (CNAME chain, entry
// point addresses and their reverse DNS) and 30 sequential PING calls (median, p90).
// Guarded by a random token. Never prints the hostname, the addresses or the token: only masked.
import { promises as dns } from 'node:dns';

const t = () => performance.now();
const r1 = (x) => Math.round(x * 10) / 10;
const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
/** Keeps the region part of a reverse DNS name, masks the address part. */
const maskPtr = (name) => name.replace(/^[^.]*\./, '*.');

export async function GET(request) {
  if (request.headers.get('x-probe-token') !== process.env.PROBE_TOKEN) {
    return new Response('forbidden', { status: 403 });
  }
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const host = new URL(url).hostname;

  // DNS path: does the hostname go through global-latency.upstash.io, and to which region?
  const cnames = [];
  let name = host;
  for (let i = 0; i < 5; i++) {
    try {
      const [next] = await dns.resolveCname(name);
      // Shows only Upstash names (the label before `.upstash.io` is theirs, not ours).
      cnames.push(next.endsWith('.upstash.io') ? next : 'other');
      name = next;
    } catch {
      break;
    }
  }
  const addresses = await dns.resolve4(host).catch(() => []);
  const reverse = await Promise.all(
    addresses.map((address) =>
      dns.reverse(address).then((names) => names.map(maskPtr), () => ['(no ptr)']),
    ),
  );

  const ping = async () => {
    const started = t();
    const response = await fetch(`${url}/ping`, { headers: { authorization: `Bearer ${token}` } });
    await response.text();
    return { ms: t() - started, status: response.status };
  };
  await ping(); // connection warm-up, not counted
  const samples = [];
  for (let i = 0; i < 30; i++) samples.push(await ping());
  const sorted = samples.map((s) => s.ms).sort((a, b) => a - b);

  return Response.json({
    region: process.env.VERCEL_REGION ?? null,
    cnames,
    entryPoints: addresses.length,
    reverseDns: [...new Set(reverse.flat())],
    ping: {
      count: samples.length,
      statuses: [...new Set(samples.map((s) => s.status))],
      medianMs: r1(quantile(sorted, 0.5)),
      p90Ms: r1(quantile(sorted, 0.9)),
      minMs: r1(sorted[0]),
      maxMs: r1(sorted.at(-1)),
    },
  });
}
