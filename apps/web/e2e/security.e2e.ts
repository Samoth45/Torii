import { expect, test } from '@playwright/test';

test.describe('content security policy', () => {
  test('[NFR-SEC-06] pages run under the CSP without violation', async ({ page }) => {
    // Collected from the first script of the page: a violation blocked before it counts too.
    await page.addInitScript(() => {
      const seen: string[] = [];
      (window as unknown as { cspViolations: string[] }).cspViolations = seen;
      document.addEventListener('securitypolicyviolation', (event) => {
        seen.push(
          `${event.effectiveDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber}:${event.columnNumber} ${event.sample}`,
        );
      });
    });

    const response = await page.goto('/');
    expect(response?.headers()['content-security-policy']).toContain("'strict-dynamic'");
    // Headers of next.config.ts, served by the built app.
    expect(response?.headers()['x-content-type-options']).toBe('nosniff');
    expect(response?.headers()['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(response?.headers()['permissions-policy']).toContain('geolocation=()');
    // The app hydrated: Next.js scripts ran with the nonce. Not `networkidle`: link prefetches of
    // pages that answer 404 stay open in Chromium (the router does not read their body).
    await expect
      .poll(() => page.evaluate(() => typeof (window as { next?: unknown }).next))
      .toBe('object');
    expect(
      await page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations),
    ).toEqual([]);
  });

  test('[NFR-SEC-06] an injected inline script is blocked', async ({ page }) => {
    // Stored XSS: a script without the nonce in the served HTML, the CSP header left unchanged.
    await page.route('/', async (route) => {
      const response = await route.fetch();
      const html = (await response.text()).replace(
        '</body>',
        '<script>window.injected = true</script></body>',
      );
      await route.fulfill({ response, body: html });
    });

    await page.goto('/');

    // The app's own scripts, which carry the nonce, still ran.
    await expect
      .poll(() => page.evaluate(() => typeof (window as { next?: unknown }).next))
      .toBe('object');
    expect(await page.evaluate(() => (window as { injected?: boolean }).injected)).toBeUndefined();
  });
});
