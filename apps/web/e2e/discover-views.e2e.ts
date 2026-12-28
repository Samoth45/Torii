import { nextSeason, previousSeason, seasonAt } from '@torii/domain';
import type { AnimeSeason } from '@torii/domain';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// Seasons, rankings and popular works (T-312, specs 7.1) against the fake API (e2e/fake-api), and
// the links between the four « Découvrir » pages.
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

const SEASON_NAMES = { winter: 'Hiver', spring: 'Printemps', summer: 'Été', fall: 'Automne' };
const nameOf = ({ year, season }: AnimeSeason) => `${SEASON_NAMES[season]} ${String(year)}`;
const pathOf = ({ year, season }: AnimeSeason) => `/discover/seasons/${String(year)}/${season}`;

const main = (page: Page) => page.getByRole('main');
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const region = (page: Page, name: string) => main(page).getByRole('region', { name, exact: true });
const cards = (page: Page, list: string) =>
  main(page).getByRole('list', { name: list, exact: true }).getByRole('article');

test.beforeEach(async ({ page }) => {
  await isolate(page);
});

test.describe('discover views', () => {
  test.use({ locale: 'fr-FR' });

  test('[UI-03] the discover links lead to the four pages and mark the current one', async ({
    page,
  }) => {
    const current = seasonAt(Date.now());
    await page.goto('/discover?type=anime&genres=fantasy');
    const links = main(page).getByRole('navigation', { name: 'Découvrir', exact: true });
    await expect(links.getByRole('link')).toHaveText([
      'Recherche',
      'Saisons',
      'Classements',
      'Populaire',
    ]);
    await expect(links.locator('a[aria-current="page"]')).toHaveText('Recherche');
    const top = (await links.boundingBox())?.y;
    // The filters of the search are not carried to the other pages, nor back.
    for (const [label, path, heading] of [
      ['Saisons', pathOf(current), nameOf(current)],
      ['Classements', '/discover/rankings/anime', 'Classements'],
      ['Populaire', '/discover/popular', 'Populaire'],
      ['Recherche', '/discover', 'Découvrir'],
    ] as const) {
      await links.getByRole('link', { name: label }).click();
      await expect(title(page)).toHaveText(heading);
      expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(path);
      await expect(links.locator('a[aria-current="page"]')).toHaveText(label);
      expect((await links.boundingBox())?.y).toBe(top);
      await expect(
        page.getByRole('banner').getByRole('link', { name: 'Découvrir' }),
      ).toHaveAttribute('aria-current', 'page');
    }
  });

  test('[DISC-03] current season is shown by default', async ({ page }) => {
    const current = seasonAt(Date.now());
    await page.goto('/discover/seasons');
    await expect(page).toHaveURL(new RegExp(`${pathOf(current)}$`));
    await expect(title(page)).toHaveText(nameOf(current));

    // One section per format, cut to 24 works.
    await expect(cards(page, 'Films')).toHaveCount(2);
    await expect(cards(page, 'Séries TV')).toHaveCount(24);
    await region(page, 'Séries TV').getByRole('button', { name: 'Voir plus (6)' }).click();
    await expect(cards(page, 'Séries TV')).toHaveCount(30);

    // Previous and next seasons, then back.
    const seasons = main(page).getByRole('navigation', { name: 'Autres saisons' });
    await expect(seasons.getByRole('link', { name: 'Saison en cours' })).toHaveCount(0);
    await seasons.getByRole('link', { name: `Suivante : ${nameOf(nextSeason(current))}` }).click();
    await expect(title(page)).toHaveText(nameOf(nextSeason(current)));
    await expect(region(page, 'Aucun anime pour cette saison')).toBeVisible();
    await seasons.getByRole('link', { name: 'Saison en cours' }).click();
    await expect(title(page)).toHaveText(nameOf(current));
    await seasons
      .getByRole('link', { name: `Précédente : ${nameOf(previousSeason(current))}` })
      .click();
    await expect(page).toHaveURL(new RegExp(`${pathOf(previousSeason(current))}$`));
  });

  test('[DISC-03] a past season has its URL, an invalid one opens the current season', async ({
    page,
    request,
  }) => {
    await page.goto('/discover/seasons/2023/fall');
    await expect(title(page)).toHaveText('Automne 2023');
    await expect(cards(page, 'Séries TV')).toContainText(["Frieren: Beyond Journey's End"]);

    const response = await request.get('/discover/seasons/2023/autumn', { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers()['location']).toBe(pathOf(seasonAt(Date.now())));
  });

  test('[DISC-04] anime ranking pages and filters', async ({ page }) => {
    await page.goto('/discover/rankings/anime');
    const list = cards(page, 'Classement anime');
    await expect(list).toHaveCount(24);
    await expect(list.first()).toContainText('Ranked Work 1');
    await expect(list.first()).toContainText('9,10 / 10');
    await expect(main(page)).toContainText('score agrégé du catalogue anime-offline-database');
    await page.getByRole('button', { name: "Voir plus d'anime" }).click();
    await expect(list).toHaveCount(30);
    await expect(list.last()).toContainText('30');

    // Another filter shows its own first page: nothing more is read before a click.
    const nextPages: string[] = [];
    page.on('request', (request) => {
      if (/\/api\/anime\/rankings\?.*page=/.test(request.url())) nextPages.push(request.url());
    });
    await page.getByRole('button', { name: 'Format' }).click();
    await page
      .getByRole('dialog', { name: 'Format' })
      .getByRole('button', { name: 'Film' })
      .click();
    await expect(page).toHaveURL(/\/discover\/rankings\/anime\?format=movie$/);
    await expect(list).toHaveCount(2);
    await page.getByRole('button', { name: 'Année' }).click();
    await page.getByRole('textbox', { name: 'Année' }).fill('1999');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\?format=movie&year=1999$/);
    const empty = region(page, 'Aucun résultat');
    await empty.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
    await expect(page).toHaveURL(/\/discover\/rankings\/anime$/);
    // Back to the first ranking, still unfolded.
    await expect(list).toHaveCount(30);
    expect(nextPages).toEqual([]);
  });

  test('[DISC-05] manga ranking credits MangaDex', async ({ page }) => {
    await page.goto('/discover/rankings/anime');
    const types = main(page).getByRole('navigation', { name: 'Type de média' });
    await types.getByRole('link', { name: 'Manga' }).click();
    await expect(page).toHaveURL(/\/discover\/rankings\/manga$/);
    await expect(types.locator('a[aria-current="page"]')).toHaveText('Manga');
    await expect(main(page)).toContainText('Classement par note MangaDex');
    const list = cards(page, 'Classement manga');
    await expect(list.first()).toContainText('Frieren');
    await expect(list.first()).toContainText('8,91 / 10');
  });

  test('[DISC-06] popular view states its source', async ({ page }) => {
    const current = seasonAt(Date.now());
    await page.goto('/discover/popular');
    const anime = region(page, 'Anime');
    await expect(anime).toContainText('Source : anime-offline-database');
    await expect(anime).toContainText(nameOf(current));
    await expect(anime).toContainText(nameOf(previousSeason(current)));
    const manga = region(page, 'Manga');
    await expect(manga).toContainText('Les plus suivis sur MangaDex');
    await expect(manga).toContainText('Frieren');
    await expect(manga).not.toContainText(/follow/i);
  });

  test('[UI-11] the views show an explicit offline state, title and links kept', async ({
    page,
    context,
  }) => {
    for (const path of [
      '/discover/seasons/2023/fall',
      '/discover/rankings/anime',
      '/discover/popular',
    ]) {
      await page.goto(path);
      await expect(main(page).getByRole('article').first()).toBeVisible();
      await context.setOffline(true);
      await expect(page.getByRole('status').filter({ hasText: 'Hors ligne' })).toBeVisible();
      await expect(main(page).getByRole('article')).toHaveCount(0);
      await expect(title(page)).toBeVisible();
      await context.setOffline(false);
      await expect(main(page).getByRole('article').first()).toBeVisible();
    }
  });
});

for (const locale of ['fr-FR', 'en-US']) {
  test.describe(`discover views at 360 px, ${locale}`, () => {
    test.use({ locale, viewport: { width: 360, height: 780 } });

    test(`[UI-10] no horizontal scroll, the four links on one line (${locale})`, async ({
      page,
    }) => {
      const name = locale === 'fr-FR' ? 'Découvrir' : 'Discover';
      for (const path of [
        '/discover',
        '/discover/seasons',
        '/discover/rankings/anime',
        '/discover/rankings/manga',
        '/discover/popular',
      ]) {
        await page.goto(path);
        const links = main(page).getByRole('navigation', { name, exact: true });
        await expect(links).toBeVisible();
        const sizes = await links.evaluate((nav) => ({
          page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          nav: nav.scrollWidth - nav.clientWidth,
          heights: [...nav.querySelectorAll('a')].map((a) => a.getBoundingClientRect().height),
        }));
        expect(sizes.page).toBeLessThanOrEqual(0);
        expect(sizes.nav).toBeLessThanOrEqual(0);
        expect(Math.min(...sizes.heights)).toBeGreaterThanOrEqual(40);
        await expect(
          page.locator('[data-slot="bottom-tab-bar"]').getByRole('link', { name }),
        ).toHaveAttribute('aria-current', 'page');
      }
    });
  });
}
