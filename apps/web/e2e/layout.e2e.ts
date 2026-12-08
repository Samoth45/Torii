import { expect, test } from '@playwright/test';

// Layout of the app (T-209, specs 7.1, 7.6): Inter served by the app itself, mobile first without
// horizontal scroll, content across the full width up to `content-max` (2000 px).
const PAGES = ['/', '/list', '/no-such-page'];
const CONTENT_MAX = 2000;
/** `space-12`: side margin of the page from `breakpoint-2xl` (D-52). */
const PAGE_MARGIN_2XL = 48;

test.use({ locale: 'en-US' });

test.describe('layout', () => {
  test('[NFR-RGPD-09] no request is made to a font service', async ({ page, baseURL }) => {
    const fontRequests: string[] = [];
    const thirdPartyRequests: string[] = [];
    const origin = new URL(baseURL ?? '').origin;
    page.on('request', (request) => {
      const url = request.url();
      if (request.resourceType() === 'font') fontRequests.push(url);
      if (!url.startsWith('data:') && new URL(url).origin !== origin) thirdPartyRequests.push(url);
    });

    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);

    // Inter is loaded, from the app's own origin only.
    expect(fontRequests.length).toBeGreaterThan(0);
    for (const url of fontRequests) expect(new URL(url).origin).toBe(origin);
    expect(
      thirdPartyRequests.filter((url) => /fonts\.(googleapis|gstatic)\.com/.test(url)),
    ).toEqual([]);
    // The text is set in that font: the first family of the body is a loaded face of Inter.
    const loaded = await page.evaluate(() => {
      const first = getComputedStyle(document.body).fontFamily.split(',')[0]?.trim() ?? '';
      const faces = [...document.fonts].filter((face) => face.family === first);
      return { first, loaded: faces.some((face) => face.status === 'loaded') };
    });
    expect(loaded.first).toMatch(/Inter/);
    expect(loaded.loaded).toBe(true);
  });

  test('[UI-10] no horizontal scroll at 360px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    for (const path of PAGES) {
      await page.goto(path);
      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(scrollWidth, path).toBeLessThanOrEqual(clientWidth);
    }
  });

  test('[UI-05] content spans the full width up to 2000px', async ({ page }) => {
    const content = page.getByRole('main');

    // Up to the cap: the content takes the whole width, minus the page margins.
    for (const width of [1280, CONTENT_MAX]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      const viewport = await page.evaluate(() => document.documentElement.clientWidth);
      const box = await content.boundingBox();
      expect(box?.x).toBe(0);
      expect(box?.width).toBe(viewport);
    }
    const padding = await content.evaluate((element) => getComputedStyle(element).paddingLeft);
    expect(padding).toBe(`${PAGE_MARGIN_2XL}px`);

    // Past the cap: 2000 px wide, centered.
    await page.setViewportSize({ width: 2600, height: 900 });
    const viewport = await page.evaluate(() => document.documentElement.clientWidth);
    const box = await content.boundingBox();
    expect(box?.width).toBe(CONTENT_MAX);
    expect(box?.x).toBe((viewport - CONTENT_MAX) / 2);
  });
});
