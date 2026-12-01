// V-05: are browser sessions tied to a persistent identifier? Three page loads in the same browser
// context (same cookies and storage), for the SDK defaults and for the privacy config with sessions kept.
import { chromium } from 'playwright';
import { startServer } from './server.mjs';

const { server, origin } = await startServer();
const browser = await chromium.launch();
for (const variant of ['default', 'privacy-sessions']) {
  const context = await browser.newContext();
  const sessions = [];
  await context.route(/sentry\.io/, async (route) => {
    const body = route.request().postData() ?? '';
    for (const line of body.split('\n')) {
      if (line.includes('"sid"')) {
        const s = JSON.parse(line);
        sessions.push({ sid: s.sid, did: s.did ?? null, init: s.init, status: s.status, attrs: Object.keys(s.attrs ?? {}), ip: s.attrs?.ip_address ?? null, ua: s.attrs?.user_agent ? 'present' : 'absent' });
      }
    }
    await route.continue();
  });
  const page = await context.newPage();
  for (let load = 1; load <= 3; load++) {
    await page.goto(`${origin}/works/${load}`);
    await page.evaluate((v) => window.__v05.start(v), variant);
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__v05.flush());
    await page.waitForTimeout(500);
  }
  const storage = await page.evaluate(async () => ({ ls: localStorage.length, ss: sessionStorage.length, idb: (await indexedDB.databases()).length }));
  const cookies = (await context.cookies()).length;
  const sids = new Set(sessions.map((s) => s.sid));
  console.log(`\n== ${variant}: ${sessions.length} session updates over 3 page loads, ${sids.size} distinct sid; cookies ${cookies}, storage ${JSON.stringify(storage)}`);
  console.log(sessions);
  await context.close();
}
await browser.close();
server.close();
