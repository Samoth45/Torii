import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

// Discover page (T-311, specs 7.1–7.3) against the fake API (e2e/fake-api): search, tag groups
// (`GET /tags`, fixtures `tags` of e2e/fixtures/catalog.json) and the tag links of the work pages.
// The fake search follows 4.3 on the fixtures; the real API is covered by its integration tests.
const ANIME_FRIEREN = '0b4a3d4e-5f00-4a5b-8b52-5f5f0d1f7a01';
const MANGA_FRIEREN = 'b0b721ff-c388-4486-aa0f-c2b0bb321512';

const COVER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><rect width="200" height="300" fill="#3b6ea5"/></svg>`;

/** Covers answered locally, any other outside request refused. */
const isolate = async (page: Page) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    if (route.request().resourceType() === 'image') {
      await route.fulfill({ contentType: 'image/svg+xml', body: COVER });
    } else {
      await route.abort();
    }
  });
  await page.route('**/img/md/**', async (route) => {
    await route.fulfill({ contentType: 'image/svg+xml', body: COVER });
  });
};

/** The searchable list of a tag menu (combobox), once open. */
const tagSearch = (page: Page, menu: string) =>
  page.getByRole('dialog', { name: menu }).getByPlaceholder('Rechercher un tag');

const section = (page: Page, name: 'Anime' | 'Manga'): Locator =>
  page.getByRole('main').getByRole('region', { name, exact: true });

/** Titles of the result cards of a section (main title of LANG-02: the French or English one). */
const titles = (block: Locator) => block.getByRole('list').getByRole('link');

test.describe('discover page', () => {
  test.use({ locale: 'fr-FR' });

  test('[DISC-02] search state is shareable by URL', async ({ page }) => {
    await isolate(page);
    await page.goto('/discover?type=anime&genres=fantasy&sort=title');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Découvrir');
    // The filters of the URL are shown as active and removable (CA2).
    const chips = page.getByRole('list', { name: 'Filtres actifs' });
    await expect(chips.getByRole('button', { name: 'Retirer le filtre Fantasy' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Genres et tags : 1' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Trier par Titre' })).toBeVisible();
    await expect(titles(section(page, 'Anime'))).toHaveText([
      'Long Lists Saga',
      "Frieren: Beyond Journey's End",
    ]);
    await expect(section(page, 'Manga')).toHaveCount(0);

    // A change goes into the URL and keeps the rest of the search.
    await page
      .getByRole('group', { name: 'Type de média' })
      .getByRole('button', { name: 'Manga' })
      .click();
    await expect(page).toHaveURL(/\/discover\?type=manga&genres=fantasy&sort=title$/);
    await expect(titles(section(page, 'Manga'))).toHaveText(['Long Lists Manga', 'Frieren']);

    // Exclusion by tag group from the searchable menu (combobox).
    await page.getByRole('button', { name: 'Exclure' }).click();
    await tagSearch(page, 'Exclure').fill('horr');
    await page.getByRole('option', { name: 'Horreur' }).click();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/exclude=horror/);
    await expect(titles(section(page, 'Manga'))).toHaveText(['Frieren']);

    // The same URL opened again gives the same search.
    await page.reload();
    await expect(
      chips.getByRole('button', { name: 'Retirer le filtre Sans : Horreur' }),
    ).toBeVisible();
    await expect(titles(section(page, 'Manga'))).toHaveText(['Frieren']);

    // One filter removed, then all of them.
    await chips.getByRole('button', { name: 'Retirer le filtre Fantasy' }).click();
    await expect(page).toHaveURL(/\/discover\?type=manga&exclude=horror&sort=title$/);
    await page.getByRole('button', { name: 'Réinitialiser', exact: true }).click();
    await expect(page).toHaveURL(/\/discover\?type=manga&sort=title$/);
    await expect(chips).toHaveCount(0);
  });

  test('[DISC-02] exclude-only tags are offered in « Exclure » only', async ({ page }) => {
    await isolate(page);
    await page.goto('/discover?type=manga');
    await page.getByRole('button', { name: 'Genres et tags' }).click();
    await tagSearch(page, 'Genres et tags').fill('loli');
    await expect(page.getByRole('option', { name: 'Loli' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Exclure' }).click();
    await tagSearch(page, 'Exclure').fill('loli');
    await expect(page.getByRole('option', { name: 'Loli' })).toBeVisible();
  });

  test('[DISC-01] empty search shows an explicit message', async ({ page }) => {
    await isolate(page);
    await page.goto('/discover?q=aucune%20oeuvre&genres=fantasy');
    const empty = page.getByRole('region', { name: 'Aucun résultat' });
    await expect(empty).toContainText('Aucune œuvre ne correspond à cette recherche.');
    await expect(section(page, 'Anime')).toHaveCount(0);
    // Reset keeps the query.
    await empty.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
    await expect(page).toHaveURL(/\/discover\?q=aucune\+oeuvre$/);
    await expect(page.getByRole('searchbox', { name: 'Rechercher un titre' })).toHaveValue(
      'aucune oeuvre',
    );
  });

  test('[DISC-01] title search from the field, both blocks', async ({ page }) => {
    await isolate(page);
    await page.goto('/discover');
    await page.getByRole('searchbox', { name: 'Rechercher un titre' }).fill('frieren');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/discover\?q=frieren$/);
    await expect(page.getByRole('button', { name: 'Trier par Pertinence' })).toBeVisible();
    await expect(titles(section(page, 'Anime'))).toContainText(["Frieren: Beyond Journey's End"]);
    await expect(titles(section(page, 'Manga'))).toHaveText(['Frieren']);
  });

  test('[NFR-RES-01] manga block down leaves the anime block', async ({ page }) => {
    await isolate(page);
    await page.goto('/discover?q=mangadex%20en%20panne');
    await expect(section(page, 'Manga')).toContainText('MangaDex ne répond pas pour le moment');
    await expect(section(page, 'Anime')).toContainText('Aucun anime ne correspond');
  });

  test('[CAT-06] tag link from an anime page brings the work back in the results', async ({
    page,
  }) => {
    await isolate(page);
    await page.goto(`/anime/${ANIME_FRIEREN}`);
    // The group label of the interface language, linked by the group key.
    const tags = page.getByRole('region', { name: 'Genres et tags' });
    await tags.getByRole('link', { name: 'Aventure' }).click();
    await expect(page).toHaveURL(/\/discover\?type=anime&genres=adventure$/);
    await expect(titles(section(page, 'Anime'))).toContainText(["Frieren: Beyond Journey's End"]);
  });

  test('[CAT-06] tag link from a manga page brings the work back in the results', async ({
    page,
  }) => {
    await isolate(page);
    await page.goto(`/manga/${MANGA_FRIEREN}`);
    const tags = page.getByRole('region', { name: 'Genres et tags' });
    await tags.getByRole('link', { name: 'Fantasy' }).click();
    await expect(page).toHaveURL(/\/discover\?type=manga&genres=fantasy$/);
    await expect(titles(section(page, 'Manga'))).toContainText(['Frieren']);
  });

  test('[UI-11] discover shows an explicit offline state', async ({ page, context }) => {
    await isolate(page);
    await page.goto('/discover?type=anime');
    await expect(section(page, 'Anime')).toBeVisible();

    await context.setOffline(true);
    const offline = page.getByRole('status').filter({ hasText: 'Hors ligne' });
    await expect(offline).toBeVisible();
    await expect(section(page, 'Anime')).toHaveCount(0);
    // A change waits for the network: no browser error page.
    await page
      .getByRole('group', { name: 'Type de média' })
      .getByRole('button', { name: 'Manga' })
      .click();
    await expect(page).toHaveURL(/\/discover\?type=anime$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Découvrir');

    await context.setOffline(false);
    await expect(section(page, 'Anime')).toBeVisible();
  });
});
