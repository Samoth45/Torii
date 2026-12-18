import { devices, expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// Anime page (T-309, specs 7.1–7.3) against the fake API (e2e/fake-api, fixtures in
// e2e/fixtures/catalog.json). Images of the source CDNs are answered here: nothing leaves the
// machine (no real source in tests).
const FRIEREN = '0b4a3d4e-5f00-4a5b-8b52-5f5f0d1f7a01';
const SEQUEL = '6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const PARTIAL = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const MERGED = '2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f60';
const RETIRED = '3e4f5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7b';
const LONG_LISTS = '4f5a6b7c-8d9e-4fa0-9b1c-2d3e4f5a6b7c';
const UNKNOWN = '9f8e7d6c-5b4a-4398-8a7b-6c5d4e3f2a1b';

/** A made-up image: a coloured SVG of the asked ratio. */
const image = (width: number, height: number): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(width)} ${String(height)}"><rect width="${String(width)}" height="${String(height)}" fill="#3b6ea5"/></svg>`;

/** Source CDNs answered locally, any other outside request refused. */
const isolate = async (page: Page): Promise<void> => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'cdn.myanimelist.net' || url.hostname === 'image.tmdb.org') {
      const banner = url.pathname.includes('banner');
      await route.fulfill({
        contentType: 'image/svg+xml',
        body: banner ? image(1280, 720) : image(200, 300),
      });
      return;
    }
    await route.abort();
  });
};

const enrichmentRequests = (page: Page): URL[] => {
  const urls: URL[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('/enrichment')) urls.push(url);
  });
  return urls;
};

test.describe('anime page', () => {
  test.use({ locale: 'fr-FR' });

  test.beforeEach(async ({ page }) => {
    await isolate(page);
  });

  test('[CAT-01] missing fields are omitted', async ({ page }) => {
    await page.goto(`/anime/${PARTIAL}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Obscure OVA');
    // Wait for the enrichment: empty, its blocks stay out.
    await expect(page.getByText('Disponibilité inconnue.')).toBeVisible();
    const content = page.getByRole('main');
    await expect(content).not.toContainText(/null|undefined|NaN/);
    await expect(content.getByRole('term')).toHaveCount(0);
    for (const heading of ['Synopsis', 'Genres et tags', 'Œuvres liées', 'Personnages et staff']) {
      await expect(content.getByRole('heading', { name: heading })).toHaveCount(0);
    }
  });

  test('[CAT-01] every known field of the dataset is shown', async ({ page }) => {
    await page.goto(`/anime/${FRIEREN}`);
    const facts = page.getByRole('main').locator('dl');
    for (const [term, value] of [
      ['Format', 'Série TV'],
      ['Épisodes', '28'],
      ['Durée', '24 min par épisode'],
      ['Statut', 'Terminé'],
      ['Saison', 'Automne 2023'],
      ['Studios', 'Madhouse'],
      ['Producteurs', 'Aniplex et Toho'],
      ['Note', '9,1 / 10'],
    ] as const) {
      await expect(facts.locator(`div:has(dt:text-is("${term}")) dd`)).toHaveText(value);
    }
    // Localized title from the enrichment, default title under it (LANG-02).
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Frieren');
    await expect(page.getByRole('heading', { name: 'Synopsis' })).toBeVisible();
  });

  test('[CAT-03] details page renders a work with partial data', async ({ page }) => {
    const response = await page.goto(`/anime/${PARTIAL}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Obscure OVA');
    // No image: neutral cover, plain backdrop.
    await expect(page.locator('[data-slot="cover-image"]').first()).toHaveAttribute(
      'data-fallback',
      '',
    );
    await expect(page.locator('[data-slot="work-header-backdrop"]')).toHaveAttribute(
      'data-background',
      'none',
    );
    await expect(page.getByRole('region', { name: 'Sources des données' })).toBeVisible();
  });

  test('[CAT-04] related work in the catalog links to its page', async ({ page }) => {
    await page.goto(`/anime/${FRIEREN}`);
    const relations = page.getByRole('region', { name: 'Œuvres liées' });
    await expect(relations).toContainText('Suite · Anime');
    // The manga adaptation is outside the catalog: text, no link.
    await expect(relations).toContainText('Sousou no Frieren');
    await expect(relations).toContainText('Adaptation · Manga');
    await expect(relations.getByRole('link')).toHaveCount(1);

    await relations.getByRole('link', { name: 'Sousou no Frieren 2nd Season' }).click();
    await expect(page).toHaveURL(`/anime/${SEQUEL}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Sousou no Frieren 2nd Season',
    );
  });

  test('[CAT-08] details show data attributions', async ({ page }) => {
    await page.goto(`/anime/${FRIEREN}`);
    const credits = page.getByRole('region', { name: 'Sources des données' });
    await expect(credits).toContainText('anime-offline-database (cedya77) et manami-project');
    await expect(credits).toContainText('Titres, personnages et staff : MyAnimeList (via Tenrai)');
    await expect(credits).toContainText('Synopsis et images : TMDB');
    await expect(credits.getByRole('link', { name: 'Sources et attributions' })).toHaveAttribute(
      'href',
      '/sources',
    );
    const watch = page.getByRole('region', { name: 'Où regarder' });
    await expect(watch).toContainText('Données de disponibilité : JustWatch');
    await expect(watch.getByRole('link', { name: 'Voir sur TMDB' })).toHaveAttribute(
      'href',
      'https://www.themoviedb.org/tv/209867/watch?locale=FR',
    );
  });

  test('[UI-09] blurred cover background without banner', async ({ page }) => {
    await page.goto(`/anime/${FRIEREN}`);
    const backdrop = page.locator('[data-slot="work-header-backdrop"]');
    await expect(backdrop).toHaveAttribute('data-background', 'cover');
    await expect(backdrop.locator('img')).toHaveClass(/blur/);

    await page.goto(`/anime/${SEQUEL}`);
    await expect(backdrop).toHaveAttribute('data-background', 'banner');
    const banner = backdrop.locator('img');
    await expect(banner).toHaveAttribute(
      'src',
      'https://image.tmdb.org/t/p/original/e2e-banner.jpg',
    );
    await expect(banner).not.toHaveClass(/blur/);
  });

  test('[CAT-01] merged work page redirects to the target work', async ({ page }) => {
    const response = await page.request.get(`/anime/${MERGED}`, { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers()['location']).toBe(`/anime/${FRIEREN}`);

    await page.goto(`/anime/${MERGED}`);
    await expect(page).toHaveURL(`/anime/${FRIEREN}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Frieren');
  });

  test('[CAT-01] retired work page shows the removed from catalog notice', async ({ page }) => {
    const response = await page.goto(`/anime/${RETIRED}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Retired Movie');
    await expect(page.getByText('Retirée du catalogue')).toBeVisible();
  });

  test('[UI-11] unknown work answers a dedicated 404', async ({ page }) => {
    for (const id of [UNKNOWN, 'not-a-uuid']) {
      const response = await page.goto(`/anime/${id}`);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole('heading', { name: 'Œuvre introuvable' })).toBeVisible();
    }
  });

  test('[UI-12] long tag and staff lists collapse behind show more', async ({ page }) => {
    await page.goto(`/anime/${LONG_LISTS}`);
    const main = page.getByRole('main');

    // Tags: 12 of 20, then everything, then collapsed again.
    const tags = main.getByRole('region', { name: 'Genres et tags' });
    await expect(tags.getByRole('listitem')).toHaveCount(12);
    const moreTags = tags.getByRole('button', { name: 'Voir plus (8)' });
    await expect(moreTags).toHaveAttribute('aria-expanded', 'false');
    await moreTags.click();
    await expect(tags.getByRole('listitem')).toHaveCount(20);
    await expect(tags.getByRole('listitem').last()).toHaveText('revenge');
    await tags.getByRole('button', { name: 'Voir moins' }).click();
    await expect(tags.getByRole('listitem')).toHaveCount(12);

    // Staff: 6 of 10. Characters: 7, only one over the limit, shown whole without a button (CA2).
    const people = main.getByRole('region', { name: 'Personnages et staff' });
    const staff = people.locator('[data-group="staff"]');
    const characters = people.locator('[data-group="characters"]');
    await expect(staff.getByRole('listitem')).toHaveCount(6);
    await expect(characters.getByRole('listitem')).toHaveCount(7);
    await expect(characters.getByRole('button')).toHaveCount(0);
    await staff.getByRole('button', { name: 'Voir plus (4)' }).click();
    await expect(staff.getByRole('listitem')).toHaveCount(10);

    // Producers: 3 names, then « +2 ».
    const producers = main.locator('dl div:has(dt:text-is("Producteurs")) dd');
    await expect(producers).toHaveText('Producer One, Producer Two et Producer Three +2 voir tout');
    await producers.getByRole('button', { name: '+2 voir tout' }).click();
    await expect(producers).toContainText('Producer Four et Producer Five');
    await expect(producers.getByRole('button', { name: 'Voir moins' })).toBeVisible();
  });
});

test.describe('anime page, country of « Où regarder »', () => {
  test.beforeEach(async ({ page }) => {
    await isolate(page);
  });

  test.describe('browser language without region', () => {
    test.use({ locale: 'fr' });

    test('[DISPO-02] country selector appears when no country is set', async ({ page }) => {
      const requests = enrichmentRequests(page);
      await page.goto(`/anime/${FRIEREN}`);
      const watch = page.getByRole('region', { name: 'Où regarder' });
      await expect(watch).toContainText('Choisir un pays pour voir les plateformes.');
      await expect(watch.getByRole('combobox', { name: 'Pays' })).toHaveText('Choisir un pays');
      await expect(watch.getByRole('listitem')).toHaveCount(0);
      // No country is guessed: the enrichment is asked without one.
      expect(requests.map((url) => url.searchParams.get('country'))).toEqual([null]);
    });

    test('[DISPO-02] choosing a country lists its platforms', async ({ page }) => {
      const requests = enrichmentRequests(page);
      await page.goto(`/anime/${FRIEREN}`);
      const watch = page.getByRole('region', { name: 'Où regarder' });
      await watch.getByRole('combobox', { name: 'Pays' }).click();
      await page.getByPlaceholder('Rechercher un pays').fill('Belgique');
      await page.keyboard.press('Enter');
      await expect(watch.getByRole('combobox', { name: 'Pays' })).toHaveText('Belgique');
      await expect(watch.getByRole('listitem')).toHaveCount(2);
      await expect(watch).toContainText('Crunchyroll');
      expect(requests.at(-1)?.searchParams.get('country')).toBe('BE');
    });
  });

  test.describe('browser language with region', () => {
    test.use({ locale: 'fr-CA' });

    test('[DISPO-02] country is preselected from the browser language', async ({ page }) => {
      const requests = enrichmentRequests(page);
      await page.goto(`/anime/${FRIEREN}`);
      const watch = page.getByRole('region', { name: 'Où regarder' });
      // The country in use stays visible above the platforms, and can be changed.
      await expect(watch.getByRole('combobox', { name: 'Pays' })).toHaveText('Canada');
      await expect(watch.getByRole('listitem')).toHaveCount(2);
      expect(requests.map((url) => url.searchParams.get('country'))).toEqual(['CA']);

      await watch.getByRole('combobox', { name: 'Pays' }).click();
      await page.getByPlaceholder('Rechercher un pays').fill('France');
      await page.keyboard.press('Enter');
      await expect(watch.getByRole('combobox', { name: 'Pays' })).toHaveText('France');
      await expect(watch.getByRole('link', { name: 'Voir sur TMDB' })).toHaveAttribute(
        'href',
        /locale=FR$/,
      );
    });
  });
});

test.describe('anime page performance', () => {
  // Mobile profile: Pixel 7 screen and user agent, network and CPU slowed down like Lighthouse's
  // mobile run (150 ms RTT, 1.6 Mbit/s down, CPU × 4).
  const { defaultBrowserType: _browser, ...pixel7 } = devices['Pixel 7'];
  test.use({ ...pixel7, locale: 'fr-FR' });

  test('[NFR-PERF-02] details page LCP under 2.5s (front against the simulated API, mobile profile)', async ({
    page,
  }) => {
    await isolate(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    await page.goto(`/anime/${FRIEREN}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const lcp = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          new PerformanceObserver((list) => {
            const entries = list.getEntries();
            resolve(entries.at(-1)?.startTime ?? Number.POSITIVE_INFINITY);
          }).observe({ type: 'largest-contentful-paint', buffered: true });
        }),
    );
    test.info().annotations.push({ type: 'lcp-ms', description: String(Math.round(lcp)) });
    expect(lcp).toBeGreaterThan(0);
    expect(lcp).toBeLessThan(2500);
  });
});
