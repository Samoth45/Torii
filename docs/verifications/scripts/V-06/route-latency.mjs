// V-06 throwaway: PING latency through the entry point given by each resolver (only the entry region is printed).
import https from "node:https";
import { promises as dns } from "node:dns";
const u = new URL(process.env.V06_UPSTASH_REDIS_REST_URL);
const token = process.env.V06_UPSTASH_REDIS_REST_TOKEN;
async function ipsVia(servers) { const r = new dns.Resolver(); if (servers) r.setServers(servers); return r.resolve4(u.hostname); }
async function regionOf(ip) { const n = await dns.reverse(ip).catch(() => []); return (n[0] || "").match(/(eu|us)-[a-z]+-\d/)?.[0] || "?"; }
function ping(agent) {
  return new Promise((ok, ko) => {
    const t0 = performance.now();
    const req = https.request({ host: u.hostname, path: "/ping", method: "GET", agent, headers: { Authorization: "Bearer " + token } }, (res) => { res.resume(); res.on("end", () => ok(performance.now() - t0)); });
    req.on("error", ko); req.end();
  });
}
const out = {};
for (const [label, servers] of [["system resolver", null], ["1.1.1.1 resolver", ["1.1.1.1"]]]) {
  const ips = await ipsVia(servers);
  const ip = ips[0];
  const agent = new https.Agent({ keepAlive: true, lookup: (h, o, cb) => (o && o.all ? cb(null, [{ address: ip, family: 4 }]) : cb(null, ip, 4)) });
  await ping(agent); // warm-up (TLS)
  const s = []; for (let i = 0; i < 30; i++) s.push(await ping(agent));
  s.sort((a, b) => a - b);
  out[label] = { entryRegion: await regionOf(ip), n: 30, min: +s[0].toFixed(1), p50: +s[15].toFixed(1), p90: +s[27].toFixed(1), max: +s[29].toFixed(1) };
  agent.destroy();
}
console.log(JSON.stringify(out, null, 2));
