import { expect, test } from '@playwright/test';

const SENTRY_INGEST = 'https://o1.ingest.de.sentry.io/**';

/** Item types of a Sentry envelope (JSON lines: envelope header, then item header and payload). */
const itemTypes = (envelope: string): string[] =>
  envelope
    .split('\n')
    .filter((line) => line !== '')
    .slice(1)
    .filter((_, index) => index % 2 === 0)
    .map((line) => (JSON.parse(line) as { type?: string }).type ?? '?');

test.describe('browser error tracking', () => {
  test('[NFR-RGPD-07] browser storage stays empty after an error', async ({ page, context }) => {
    const envelopes: string[] = [];
    const otherHosts = new Set<string>();
    page.on('request', (request) => {
      const { host } = new URL(request.url());
      if (host !== '127.0.0.1:3100' && host !== 'o1.ingest.de.sentry.io') otherHosts.add(host);
    });
    await page.route(SENTRY_INGEST, async (route) => {
      envelopes.push(route.request().postData() ?? '');
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });

    await page.goto('/?token=page-secret#section');
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error('Rendering failed for jane@example.com on /works/12345?token=page-secret');
      });
    });
    await expect.poll(() => envelopes.length).toBeGreaterThan(0);

    // Errors only: no session (release health), no transaction, no replay, no client report.
    expect(envelopes.flatMap(itemTypes)).toEqual(['event']);
    expect(envelopes.join('\n')).not.toMatch(
      /jane|example\.com|page-secret|12345|section|HeadlessChrome|user_agent|ip_address/,
    );

    // Nothing written in the browser by the SDK (H-09, V-05 § 4.1).
    expect(await context.cookies()).toEqual([]);
    const storage = await page.evaluate(async () => ({
      local: window.localStorage.length,
      session: window.sessionStorage.length,
      indexedDb: (await window.indexedDB.databases()).map((db) => db.name),
      caches: await window.caches.keys(),
    }));
    expect(storage).toEqual({ local: 0, session: 0, indexedDb: [], caches: [] });

    // No tunnel and no third party: only our origin and the EU ingestion domain.
    expect([...otherHosts]).toEqual([]);
  });
});
