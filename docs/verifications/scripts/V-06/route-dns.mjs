// V-06 throwaway: DNS chain of the REST host through three resolvers (host and IPs masked).
import { promises as dns } from "node:dns"; const { Resolver } = dns;
const host = new URL(process.env.V06_UPSTASH_REDIS_REST_URL).hostname;
const mask = (s) => s.replaceAll(host, "<db-host>").replace(/\d+[-.]\d+[-.]\d+[-.]\d+/g, "<ip>");
const out = {};
for (const [name, servers] of [["system", null], ["cloudflare", ["1.1.1.1"]], ["google", ["8.8.8.8"]]]) {
  const r = new Resolver(); if (servers) r.setServers(servers);
  const cn = await r.resolveCname(host).catch((e) => e.code);
  const ips = await r.resolve4(host).catch((e) => e.code);
  const rev = [];
  for (const ip of Array.isArray(ips) ? ips : []) rev.push(...(await dns.reverse(ip).catch((e) => [e.code])));
  out[name] = { cname: Array.isArray(cn) ? cn.map(mask) : cn, ipCount: Array.isArray(ips) ? ips.length : ips, reverse: rev.map(mask) };
}
// Domain-level: the parent zone of the db host
const parts = host.split("."); const parent = parts.slice(1).join(".");
out.parentZone = parent;
// Response headers of a PING (no secret printed)
const res = await fetch(process.env.V06_UPSTASH_REDIS_REST_URL + "/ping", { headers: { Authorization: "Bearer " + process.env.V06_UPSTASH_REDIS_REST_TOKEN } });
out.headers = Object.fromEntries([...res.headers].filter(([k]) => !/cookie|auth/i.test(k)).map(([k, v]) => [k, mask(v)]));
console.log(JSON.stringify(out, null, 2));
