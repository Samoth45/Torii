import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// Manga page (T-310, specs 7.1–7.3) against the fake API (e2e/fake-api, fixtures in
// e2e/fixtures/catalog.json). The covers of the relay route are answered here: the made-up
// signatures of the fixtures never reach MangaDex.
const FRIEREN = 'b0b721ff-c388-4486-aa0f-c2b0bb321512';
const PARTIAL = 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f';
const LONG_LISTS = 'd2e3f4a5-b6c7-4d8e-9f0a-1b2c3d4e5f6a';
const UNAVAILABLE = 'e3f4a5b6-c7d8-4e9f-8a0b-1c2d3e4f5a6b';
const UNKNOWN = 'f4a5b6c7-d8e9-4f0a-9b1c-2d3e4f5a6b7c';

const COVER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><rect width="200" height="300" fill="#3b6ea5"/></svg>`;

/** Covers of the relay route answered locally, any other outside request refused. */
const isolate = async (page: Page): Promise<string[]> => {
  const covers: string[] = [];
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.route('**/img/md/**', async (route) => {
    covers.push(new URL(route.request().url()).pathname);
    await route.fulfill({ contentType: 'image/svg+xml', body: COVER });
  });
  return covers;
};

const fact = (page: Page, term: string) =>
  page.getByRole('main').locator(`dl div:has(dt:text-is("${term}")) dd`);

test.describe('manga page', () => {
  test.use({ locale: 'fr-FR' });

  test('[CAT-02] manga details page shows status, demographic and authors', async ({ page }) => {
    await isolate(page);
    const response = await page.goto(`/manga/${FRIEREN}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Frieren');
    for (const [term, value] of [
      ['Statut', 'Terminé'],
      ['Démographie', 'Shōnen'],
      ['Année', '2020'],
      ['Chapitres', '140'],
      ['Auteurs', 'Yamada Kanehito'],
      ['Artistes', 'Abe Tsukasa'],
      ['Note MangaDex', '8,9 / 10'],
    ] as const) {
      await expect(fact(page, term)).toHaveText(value);
    }
    // Each author and artist leads to their works (CA1, CAT-05).
    await expect(
      fact(page, 'Auteurs').getByRole('link', { name: 'Yamada Kanehito' }),
    ).toHaveAttribute('href', '/authors/f5d2a6e1-3b4c-4d5e-8f6a-7b8c9d0e1f2a');
    await expect(fact(page, 'Artistes').getByRole('link', { name: 'Abe Tsukasa' })).toHaveAttribute(
      'href',
      '/authors/a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
    );
    // Description in the interface language, tags.
    await expect(page.getByRole('region', { name: 'Résumé' })).toContainText(
      'Une mage elfe survit au héros',
    );
    await expect(
      page.getByRole('region', { name: 'Genres et tags' }).getByRole('listitem'),
    ).toHaveCount(3);
    // No chapter list, no reading link other than the official ones (CA2).
    await expect(page.getByRole('main')).not.toContainText(/chapitre \d|scantrad/i);
  });

  test('[CAT-08] manga details credit MangaDex', async ({ page }) => {
    await isolate(page);
    await page.goto(`/manga/${FRIEREN}`);
    const credits = page.getByRole('region', { name: 'Sources des données' });
    await expect(credits).toHaveText(/Données : MangaDex/);
    await expect(credits.getByRole('link', { name: 'Sources et attributions' })).toHaveAttribute(
      'href',
      '/sources',
    );
  });

  test('[DISPO-03] official links render', async ({ page }) => {
    await isolate(page);
    await page.goto(`/manga/${FRIEREN}`);
    const where = page.getByRole('region', { name: 'Où lire' });
    const links = where.getByRole('link');
    await expect(links).toHaveCount(4);
    for (const [index, [name, domain, href]] of [
      ['Édition anglaise officielle', 'viz.com', 'https://www.viz.com/frieren'],
      ['Édition originale officielle', 'websunday.net', 'https://websunday.net/rensai/frieren/'],
      ['BookWalker', 'bookwalker.jp', 'https://bookwalker.jp/series/228342/'],
      // A key of `officialLinks` (CA1): a generic name, the domain tells where it leads.
      ['Lien officiel', 'crunchyroll.com', 'https://www.crunchyroll.com/series/e2e/frieren'],
    ].entries()) {
      const link = links.nth(index);
      await expect(link).toHaveAccessibleName(`${name ?? ''} ${domain ?? ''}`);
      await expect(link).toHaveAttribute('href', href ?? '');
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    await expect(where).toContainText('Liens officiels saisis par la communauté MangaDex.');
  });

  test('[D-45] manga page cover goes through the relay route at 512 px', async ({ page }) => {
    const covers = await isolate(page);
    await page.goto(`/manga/${FRIEREN}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect.poll(() => covers.length).toBeGreaterThan(0);
    expect(covers.every((path) => path.endsWith('.512.jpg'))).toBe(true);
  });

  test('[CAT-03] manga page renders a work with partial data', async ({ page }) => {
    await isolate(page);
    const response = await page.goto(`/manga/${PARTIAL}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Obscure Oneshot');
    const main = page.getByRole('main');
    await expect(main).not.toContainText(/null|undefined|NaN/);
    await expect(main.getByRole('term')).toHaveCount(0);
    for (const heading of ['Résumé', 'Genres et tags']) {
      await expect(main.getByRole('heading', { name: heading })).toHaveCount(0);
    }
    await expect(page.locator('[data-slot="cover-image"]').first()).toHaveAttribute(
      'data-fallback',
      '',
    );
    await expect(page.getByRole('region', { name: 'Où lire' })).toContainText(
      'Aucun lien officiel connu.',
    );
    await expect(page.getByRole('region', { name: 'Sources des données' })).toBeVisible();
  });

  test('[LANG-03] manga description falls back to the other interface language', async ({
    page,
  }) => {
    await isolate(page);
    await page.goto(`/manga/${LONG_LISTS}`);
    const description = page.getByRole('region', { name: 'Résumé' });
    await expect(description).toContainText('Résumé disponible en anglais seulement.');
    await expect(description.locator('p[lang="en"]')).toHaveText('English only.');
  });

  test('[UI-12] long tag and author lists collapse behind show more', async ({ page }) => {
    await isolate(page);
    await page.goto(`/manga/${LONG_LISTS}`);
    const tags = page.getByRole('region', { name: 'Genres et tags' });
    await expect(tags.getByRole('listitem')).toHaveCount(12);
    await tags.getByRole('button', { name: 'Voir plus (8)' }).click();
    await expect(tags.getByRole('listitem')).toHaveCount(20);

    // Authors: 3 names, then « +2 »; the hidden ones are links too once shown.
    const authors = fact(page, 'Auteurs');
    await expect(authors.getByRole('link')).toHaveCount(3);
    await authors.getByRole('button', { name: '+2 voir tout' }).click();
    await expect(authors.getByRole('link')).toHaveCount(5);
    await expect(authors.getByRole('link', { name: 'Author Five' })).toHaveAttribute(
      'href',
      '/authors/00000005-0000-4000-8000-000000000005',
    );
    // A single artist: no button.
    await expect(fact(page, 'Artistes').getByRole('button')).toHaveCount(0);
  });

  test('[UI-11] unknown manga answers a dedicated 404', async ({ page }) => {
    await isolate(page);
    for (const id of [UNKNOWN, 'not-a-uuid']) {
      const response = await page.goto(`/manga/${id}`);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole('heading', { name: 'Œuvre introuvable' })).toBeVisible();
    }
  });

  test('[UI-11] MangaDex unavailable shows the error state', async ({ page }) => {
    await isolate(page);
    await page.goto(`/manga/${UNAVAILABLE}`);
    await expect(
      page.getByRole('alert').filter({ hasText: 'Impossible de charger cette page' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible();
  });
});
