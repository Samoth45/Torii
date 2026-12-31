import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// Studio and author pages (T-321, specs 7.1) against the fake API (e2e/fake-api).
const COVER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><rect width="200" height="300" fill="#3b6ea5"/></svg>`;
const LONG_LISTS = '4f5a6b7c-8d9e-4fa0-9b1c-2d3e4f5a6b7c';
const STUDIO_PATH = `/studios/${encodeURIComponent("l'ete d/visual 100%")}`;
const AUTHOR = 'f5d2a6e1-3b4c-4d5e-8f6a-7b8c9d0e1f2a';

const main = (page: Page) => page.getByRole('main');
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const cards = (page: Page) => main(page).getByRole('article');

test.use({ locale: 'fr-FR' });

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    if (route.request().resourceType() === 'image')
      await route.fulfill({ contentType: 'image/svg+xml', body: COVER });
    else await route.abort();
  });
  await page.route('**/img/md/**', async (route) => {
    await route.fulfill({ contentType: 'image/svg+xml', body: COVER });
  });
});

test('[CAT-05] studio page lists its works sortable by year', async ({ page }) => {
  await page.goto(STUDIO_PATH);
  await expect(title(page)).toHaveText("L'été D/visual 100%");
  await expect(cards(page)).toHaveCount(24);
  await expect(cards(page).first()).toContainText('2025');
  // The next page goes through the `/api` proxy with the same encoded slug.
  await main(page).getByRole('button', { name: "Voir plus d'anime" }).click();
  await expect(cards(page)).toHaveCount(30);
  await main(page).getByRole('button', { name: 'Trier par' }).click();
  await page.getByRole('button', { name: 'Score', exact: true }).click();
  await expect(page).toHaveURL(/\?sort=score$/);
  await expect(cards(page).first()).toContainText('1996');
});

test('[CAT-05] studio slug survives a space, a slash, an apostrophe and an accent', async ({
  page,
}) => {
  await page.goto(`/anime/${LONG_LISTS}`);
  const link = main(page).getByRole('link', { name: "L'été D/visual 100%" });
  await expect(link).toHaveAttribute('href', STUDIO_PATH);
  await link.click();
  await expect(title(page)).toHaveText("L'été D/visual 100%");
});

test('[CAT-05] unknown studio and author answer a dedicated 404', async ({ page }) => {
  expect((await page.goto('/studios/nobody'))?.status()).toBe(404);
  await expect(main(page)).toContainText('Studio introuvable');
  expect((await page.goto('/authors/0190a8b2-7c3e-7f00-8000-000000000001'))?.status()).toBe(404);
  await expect(main(page)).toContainText('Auteur introuvable');
});

test("[CAT-05] author page lists the author's manga", async ({ page }) => {
  await page.goto(`/authors/${AUTHOR}`);
  await expect(title(page)).toHaveText('Yamada Kanehito');
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toContainText('Auteur, ');
  await expect(main(page)).toContainText('Données manga : MangaDex');
});

test('[UI-11] empty, error and offline states of the studio and author pages', async ({
  page,
  context,
}) => {
  await page.goto('/studios/red%20studio');
  await expect(main(page)).toContainText('Aucune œuvre à afficher');
  await page.goto('/authors/e3f4a5b6-c7d8-4e9f-8a0b-1c2d3e4f5a6c');
  await expect(main(page).getByRole('button', { name: 'Réessayer' })).toBeVisible();
  await page.goto(STUDIO_PATH);
  await expect(cards(page)).toHaveCount(24);
  await context.setOffline(true);
  await expect(cards(page)).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: 'Réessayer' })).toBeVisible();
});
