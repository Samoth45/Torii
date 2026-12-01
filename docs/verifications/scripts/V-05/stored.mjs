// V-05: reads back, through the Sentry API (EU region, de.sentry.io), the events sent by inspect.mjs
// and prints what Sentry stored. The real IP and the city are masked in the output.
// Usage: node --env-file=../../../../.env stored.mjs
import { readFile } from 'node:fs/promises';

const token = process.env.V05_SENTRY_AUTH_TOKEN;
if (!token) throw new Error('Missing environment variable V05_SENTRY_AUTH_TOKEN');
const API = 'https://de.sentry.io/api/0';
const ORG = 'samoth45';
const PROJECT = 'torii-v05-check';
const get = async (path) => {
  const res = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${token}` } });
  return { status: res.status, body: await res.json() };
};
const maskIp = (v) => (typeof v === 'string' && /\d+\.\d+\.\d+\.\d+|:/.test(v) ? '<ip masquée>' : v);

const project = await get(`/projects/${ORG}/${PROJECT}/`);
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));
console.log('project settings', JSON.stringify(pick(project.body, ['scrubIPAddresses', 'dataScrubber', 'dataScrubberDefaults', 'sensitiveFields', 'safeFields', 'relayPiiConfig', 'scrapeJavaScript'])));
const org = await get(`/organizations/${ORG}/`);
console.log('organization settings', org.status === 200 ? JSON.stringify(pick(org.body, ['scrubIPAddresses', 'dataScrubber', 'dataScrubberDefaults', 'sensitiveFields', 'relayPiiConfig'])) : `HTTP ${org.status} (${org.body.detail})`);

const PLANTED = /3f6c2a9e|fake\.user|fake-secret|private-search|12345|Frieren|Mozilla|page-secret|nav-secret|fake-bearer|theme=dark|fake-ref/;
for (const variant of ['default', 'privacy']) {
  const out = JSON.parse(await readFile(new URL(`./out/${variant}.json`, import.meta.url), 'utf8'));
  for (const id of out.envelopes.flatMap((e) => e.eventIds)) {
    const { status, body: ev } = await get(`/projects/${ORG}/${PROJECT}/events/${id}/`);
    if (status !== 200) { console.log(variant, id, `HTTP ${status}`); continue; }
    const req = ev.entries.find((e) => e.type === 'request')?.data;
    const raw = JSON.stringify(ev);
    console.log(JSON.stringify({
      variant,
      eventId: id.slice(0, 8),
      user: {
        ip_address: maskIp(ev.user?.ip_address),
        geo: ev.user?.geo ? { ...ev.user.geo, city: ev.user.geo.city ? '<ville masquée>' : undefined } : null,
        id: ev.user?.id, email: ev.user?.email,
      },
      tagUser: maskIp(ev.tags.find((t) => t.key === 'user')?.value?.replace(/^ip:/, '')) ?? null,
      request: req ? { url: req.url, query: req.query, headers: req.headers?.map(([k]) => k) } : null,
      contexts: Object.keys(ev.contexts ?? {}),
      browser: ev.contexts?.browser?.name ?? null,
      os: ev.contexts?.os?.name ?? null,
      culture: ev.contexts?.culture ?? null,
      breadcrumbCategories: ev.entries.find((e) => e.type === 'breadcrumbs')?.data.values.map((b) => b.category),
      exceptionValues: ev.entries.find((e) => e.type === 'exception')?.data.values.map((v) => v.value),
      plantedValuesFound: (raw.match(new RegExp(PLANTED, 'g')) ?? []).filter((v, i, a) => a.indexOf(v) === i),
      ipLikeStrings: (raw.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g) ?? []).length,
    }));
  }
}
