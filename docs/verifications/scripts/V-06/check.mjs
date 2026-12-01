// V-06 throwaway check: region, liveness, latency and command costs on the Upstash database.
// Reads V06_UPSTASH_REDIS_REST_URL / V06_UPSTASH_REDIS_REST_TOKEN from the environment only.
// Never prints the URL, the token or the database hostname. All keys use the "v06:" prefix
// and are deleted at the end.
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";
import { promises as dns } from "node:dns";

const url = process.env.V06_UPSTASH_REDIS_REST_URL;
const token = process.env.V06_UPSTASH_REDIS_REST_TOKEN;
if (!url || !token) {
  console.error("Missing V06_UPSTASH_REDIS_REST_URL or V06_UPSTASH_REDIS_REST_TOKEN");
  process.exit(1);
}

const redis = new Redis({ url, token, enableAutoPipelining: false });
const PREFIX = "v06";

// ---------- 1. Region (DNS + reverse DNS, only the cloud region part is printed) ----------
async function regionHints() {
  const host = new URL(url).hostname;
  const out = { reverseRegions: [], cnameHints: [] };
  try {
    const cnames = await dns.resolveCname(host).catch(() => []);
    for (const c of cnames) {
      const m = c.match(/(eu|us|ap|sa|ca|af|me)-[a-z]+-\d/g);
      if (m) out.cnameHints.push(...m);
    }
    const ips = await dns.resolve4(host);
    for (const ip of ips) {
      const names = await dns.reverse(ip).catch(() => []);
      for (const n of names) {
        const m = n.match(/(eu|us|ap|sa|ca|af|me)-[a-z]+-\d/g);
        out.reverseRegions.push(m ? m.join(",") : n.replace(/[\d-]+/g, "#")); // mask IP digits
      }
    }
  } catch (e) {
    out.error = String(e.message);
  }
  return out;
}

// ---------- 2. Command counter (INFO is not billed; read total_commands_processed if exposed) ----------
async function infoStats() {
  try {
    const info = await redis.exec(["INFO"]);
    const pick = {};
    for (const line of String(info).split(/\r?\n/)) {
      const [k, v] = line.split(":");
      if (["redis_version", "maxmemory_policy", "aof_enabled", "rdb_last_bgsave_status"].includes(k)) pick[k] = v?.trim();
    }
    pick.sections = String(info).split(/\r?\n/).filter((l) => l.startsWith("#")).join(" ");
    return pick;
  } catch (e) {
    return { error: String(e.message) };
  }
}
// The INFO counter turned out to be inconsistent through the REST gateway (negative deltas
// on run 1), so commands are counted on the client side instead: every HTTP request sent by
// the SDK is intercepted and the top-level commands it carries are recorded. Commands run
// inside a Lua script (redis.call) are not visible here: they are added from the billing
// rule "EVAL/EVALSHA = 1 + one per redis.call" and the ratelimit cost table.
const sent = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  let cmds = [];
  try {
    const body = JSON.parse(init?.body ?? "null");
    const path = new URL(typeof input === "string" ? input : input.url).pathname;
    if (Array.isArray(body) && Array.isArray(body[0])) cmds = body.map((c) => String(c[0]).toUpperCase()); // pipeline / multi-exec
    else if (Array.isArray(body)) cmds = [String(body[0]).toUpperCase()];
    if (path.includes("multi-exec")) cmds = ["MULTI", ...cmds, "EXEC"];
  } catch {}
  const res = await realFetch(input, init);
  const clone = res.clone();
  let error = null;
  try {
    const j = await clone.json();
    if (j && j.error) error = String(j.error).slice(0, 40);
  } catch {}
  sent.push({ cmds, status: res.status, error });
  return res;
};

async function measure(label, fn) {
  const start = sent.length;
  const t0 = performance.now();
  const result = await fn();
  const ms = performance.now() - t0;
  const reqs = sent.slice(start);
  return {
    label,
    httpRequests: reqs.length,
    commands: reqs.flatMap((r) => r.cmds).join(" "),
    errors: reqs.filter((r) => r.error).map((r) => r.error),
    ms: Math.round(ms),
    result,
  };
}

// ---------- 3. Latency ----------
async function latency(n = 30) {
  const samples = [];
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    await redis.ping();
    samples.push(performance.now() - t0);
  }
  samples.sort((x, y) => x - y);
  const q = (p) => Math.round(samples[Math.min(samples.length - 1, Math.floor(p * samples.length))] * 10) / 10;
  return { n, min: q(0), p50: q(0.5), p90: q(0.9), max: q(0.999) };
}

// ---------- 4. Operations planned by the specs (4.4, 4.5, 6.4, ADR-017) ----------
const cacheKey = `${PREFIX}:cache:mangadex:manga:test-id`;
const lockKey = `${PREFIX}:lock:${cacheKey}`;
const recsKey = `${PREFIX}:recs:user-test`;

async function main() {
  const report = { date: new Date().toISOString(), node: process.version };
  report.region = await regionHints();
  report.info = await infoStats();

  // Liveness
  report.ping = await redis.ping();
  await redis.set(`${PREFIX}:hello`, "world", { ex: 300 });
  report.getAfterSet = await redis.get(`${PREFIX}:hello`);

  report.latencyPing = await latency(30);
  // Latency of a GET (billed) on a small set
  const g = [];
  for (let i = 0; i < 10; i++) {
    const t0 = performance.now();
    await redis.get(`${PREFIX}:hello`);
    g.push(performance.now() - t0);
  }
  g.sort((x, y) => x - y);
  report.latencyGet = { n: 10, p50: Math.round(g[5] * 10) / 10, max: Math.round(g[9] * 10) / 10 };


  const ops = [];
  // Cache-aside
  ops.push(await measure("cache: read miss (GET)", () => redis.get(cacheKey)));
  ops.push(await measure("cache: anti-stampede lock (SET NX EX 10)", () => redis.set(lockKey, "1", { nx: true, ex: 10 })));
  ops.push(await measure("cache: write (SET EX 30 d)", () => redis.set(cacheKey, { data: { title: "x" }, fetchedAt: Date.now() - 2 * 86400_000 }, { ex: 30 * 86400 })));
  ops.push(await measure("cache: release lock (DEL)", () => redis.del(lockKey)));
  ops.push(await measure("cache: read hit (GET)", () => redis.get(cacheKey)));
  ops.push(await measure("cache: lock already held (SET NX fails)", async () => {
    await redis.set(lockKey, "1", { nx: true, ex: 10 });
    return redis.set(lockKey, "1", { nx: true, ex: 10 });
  }));
  await redis.del(lockKey);
  ops.push(await measure("recs: invalidation by push (DEL)", () => redis.del(recsKey)));

  // Inbound rate limit, sliding window, as in 4.4 (60 / min on push). New instance per phase
  // to see the first call (NOSCRIPT -> EVAL) and the steady state.
  const rlPush = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "1 m"), prefix: `${PREFIX}:rl:push`, analytics: false });
  ops.push(await measure("ratelimit sliding: 1st call ever (script not cached)", () => rlPush.limit("user-a")));
  ops.push(await measure("ratelimit sliding: 2nd call same id", () => rlPush.limit("user-a")));
  ops.push(await measure("ratelimit sliding: 3rd call same id", () => rlPush.limit("user-a")));
  ops.push(await measure("ratelimit sliding: 1st call new id", () => rlPush.limit("user-b")));

  // Rate-limited path: 2 / min, third call is refused (miss), fourth hits the ephemeral cache
  const rlTight = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(2, "1 m"), prefix: `${PREFIX}:rl:tight`, analytics: false });
  await rlTight.limit("user-c");
  await rlTight.limit("user-c");
  ops.push(await measure("ratelimit sliding: refused, cache miss", () => rlTight.limit("user-c")));
  ops.push(await measure("ratelimit sliding: refused, ephemeral cache hit", () => rlTight.limit("user-c")));

  // Outbound shared token (ADR-017): e.g. MangaDex 4 req/s, shared key per source
  const rlOut = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(4, "1 s"), prefix: `${PREFIX}:rl:out`, analytics: false, ephemeralCache: false });
  ops.push(await measure("outbound token sliding 4/s: granted", () => rlOut.limit("mangadex")));
  const rlOutFixed = new Ratelimit({ redis, limiter: Ratelimit.fixedWindow(4, "1 s"), prefix: `${PREFIX}:rl:outfixed`, analytics: false, ephemeralCache: false });
  ops.push(await measure("outbound token fixed 4/s: 1st call", () => rlOutFixed.limit("mangadex")));
  ops.push(await measure("outbound token fixed 4/s: 2nd call", () => rlOutFixed.limit("mangadex")));
  // Burst of 10 calls with blockUntilReady (2 s) to count retries
  const rlBurst = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(4, "1 s"), prefix: `${PREFIX}:rl:burst`, analytics: false, ephemeralCache: false });
  ops.push(await measure("outbound token sliding 4/s: 10 parallel blockUntilReady(2 s)", async () => {
    const r = await Promise.all(Array.from({ length: 10 }, () => rlBurst.blockUntilReady("mangadex", 2000)));
    return { granted: r.filter((x) => x.success).length };
  }));

  report.ops = ops.map((o) => ({ ...o, result: summarize(o.result) }));

  // Cleanup
  let cursor = "0";
  const keys = [];
  do {
    const [next, batch] = await redis.scan(cursor, { match: `${PREFIX}:*`, count: 1000 });
    cursor = String(next);
    keys.push(...batch);
  } while (cursor !== "0");
  if (keys.length) await redis.del(...keys);
  const [, left] = await redis.scan("0", { match: `${PREFIX}:*`, count: 1000 });
  report.cleanup = { deleted: keys.length, remaining: left.length };

  console.log(JSON.stringify(report, null, 2));
}

function summarize(r) {
  if (r && typeof r === "object" && "success" in r) return { success: r.success, remaining: r.remaining, reason: r.reason };
  if (r && typeof r === "object") return JSON.stringify(r).slice(0, 80);
  return r;
}

main().catch((e) => {
  console.error("FAILED:", e.message);
  process.exit(1);
});
