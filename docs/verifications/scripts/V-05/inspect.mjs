// V-05: Playwright inspection. For each variant ("default" = SDK defaults, "privacy" = candidate
// configuration): storage before / after the error / after a reload, and every envelope sent to Sentry.
// Usage: node --env-file=../../../../.env inspect.mjs   (writes out/<variant>.json, git-ignored)
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { startServer } from './server.mjs';

const dsn = new URL(process.env.V05_SENTRY_DSN);
const mask = (s) =>
  s
    .replaceAll(dsn.username, '<public-key>')
    .replaceAll(dsn.hostname.split('.')[0], '<org-host>')
    .replaceAll(dsn.pathname.slice(1), '<project-id>')
    .replaceAll(dsn.hostname.split('.')[0].replace(/^o/, ''), '<org-id>');

// Values planted by the test page: if any reaches Sentry, it is a leak.
const PLANTED = {
  fakeUserId: '3f6c2a9e-8d1b-4c6f-9a2e-7b5d4c3a2f10',
  fakeEmail: 'fake.user@example.test',
  fakeEmailEncoded: 'fake.user%40example.test',
  queryToken: 'fake-secret-token',
  bearer: 'fake-bearer-token',
  pageQuery: 'page-secret',
  navQuery: 'nav-secret',
  navSearch: 'private-search',
  workId: '12345',
  typedText: 'my private search',
  listContent: 'Frieren',
  appCookie: 'theme=dark',
  userAgent: 'Mozilla/5.0',
};

async function storageSnapshot(context, page) {
  const cookies = (await context.cookies()).map((c) => `${c.name}=${c.value} (${c.domain})`);
  const web = await page.evaluate(async () => {
    const dump = (s) => Object.fromEntries(Array.from({ length: s.length }, (_, i) => [s.key(i), s.getItem(s.key(i))]));
    return {
      localStorage: dump(localStorage),
      sessionStorage: dump(sessionStorage),
      indexedDB: (await indexedDB.databases()).map((d) => `${d.name} v${d.version}`),
      cacheStorage: await caches.keys(),
      serviceWorkers: (await navigator.serviceWorker?.getRegistrations?.())?.length ?? 0,
    };
  });
  return { cookies, ...web };
}

function parseEnvelope(body) {
  const lines = body.split('\n').filter((l) => l.length);
  const header = JSON.parse(lines[0]);
  const items = [];
  for (let i = 1; i < lines.length; i += 2) {
    const itemHeader = JSON.parse(lines[i]);
    let payload = lines[i + 1];
    try { payload = JSON.parse(payload); } catch { /* raw */ }
    items.push({ itemHeader, payload });
  }
  return { header, items };
}

function flatten(value, prefix = '', out = []) {
  if (value && typeof value === 'object') {
    const entries = Array.isArray(value) ? value.map((v, i) => [i, v]) : Object.entries(value);
    if (!entries.length) out.push([prefix, Array.isArray(value) ? '[]' : '{}']);
    for (const [k, v] of entries) flatten(v, prefix ? `${prefix}.${k}` : String(k), out);
  } else {
    out.push([prefix, value]);
  }
  return out;
}

function leaks(text) {
  return Object.entries(PLANTED).filter(([, v]) => text.includes(v)).map(([k]) => k);
}

async function run(variant, origin, browser) {
  const context = await browser.newContext({ locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const page = await context.newPage();
  const requests = [];
  await context.route(/sentry\.io/, async (route) => {
    const req = route.request();
    const body = req.postData() ?? '';
    requests.push({ url: mask(req.url()), headers: req.headers(), body });
    await route.continue();
  });

  const pageUrl = `${origin}/works/12345?ref=fake-ref&token=page-secret#section`;
  await page.goto(pageUrl);
  await page.evaluate(() => window.__v05.appOwnStorage());
  const beforeInit = await storageSnapshot(context, page);
  await page.evaluate((v) => window.__v05.start(v), variant);
  await page.waitForTimeout(500);
  const afterInit = await storageSnapshot(context, page);
  await page.evaluate(() => window.__v05.scenario());
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__v05.flush());
  // Hide the page so the SDK flushes sessions, as when a user leaves.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(1500);
  const afterError = await storageSnapshot(context, page);
  // Reload: does anything set by Sentry survive a page load?
  await page.goto(`${origin}/works/12345`);
  await page.waitForTimeout(500);
  const afterReload = await storageSnapshot(context, page);
  await context.close();

  const envelopes = requests.map((r) => {
    const env = parseEnvelope(r.body);
    const fields = [];
    for (const [k, v] of flatten(env.header)) fields.push([`header.${k}`, v]);
    env.items.forEach((it, n) => {
      for (const [k, v] of flatten(it.itemHeader)) fields.push([`item${n}.header.${k}`, v]);
      for (const [k, v] of flatten(it.payload)) fields.push([`item${n}.${it.itemHeader.type}.${k}`, v]);
    });
    return {
      url: r.url,
      requestHeaders: Object.fromEntries(Object.entries(r.headers).filter(([k]) => !k.startsWith(':'))),
      types: env.items.map((it) => it.itemHeader.type),
      eventIds: [env.header.event_id].filter(Boolean),
      leaks: leaks(r.body),
      fields: fields.map(([k, v]) => [k, typeof v === 'string' ? mask(v) : v]),
    };
  });
  return { variant, pageUrl, storage: { beforeInit, afterInit, afterError, afterReload }, envelopes };
}

const { server, origin } = await startServer();
const browser = await chromium.launch();
await mkdir(new URL('./out/', import.meta.url), { recursive: true });
for (const variant of process.argv.slice(2).length ? process.argv.slice(2) : ['default', 'privacy']) {
  const result = await run(variant, origin, browser);
  await writeFile(new URL(`./out/${variant}.json`, import.meta.url), JSON.stringify(result, null, 2));
  console.log(`\n=== ${variant}: ${result.envelopes.length} envelopes, types ${JSON.stringify(result.envelopes.map((e) => e.types))}`);
  console.log('event ids', result.envelopes.flatMap((e) => e.eventIds));
  console.log('leaks per envelope', result.envelopes.map((e) => e.leaks));
  for (const [k, v] of Object.entries(result.storage)) console.log(`storage ${k}:`, JSON.stringify(v));
}
await browser.close();
server.close();
