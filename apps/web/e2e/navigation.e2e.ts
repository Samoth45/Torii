import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// Navigation of the app shell (T-207): top bar above `breakpoint-md` (768 px), tab bar below it,
// `/` shortcut, legal links in the footer of every page.
const MOBILE = { width: 360, height: 780 };
const DESKTOP = { width: 1280, height: 800 };

const NAV = 'Main navigation';
const ENTRIES = ['Home', 'Discover', 'My list', 'Stats'];

test.use({ locale: 'en-US' });

const topBarNav = (page: Page) => page.getByRole('banner').getByRole('navigation', { name: NAV });
const tabBar = (page: Page) =>
  page.locator('[data-slot="bottom-tab-bar"]').and(page.getByRole('navigation', { name: NAV }));

test.describe('navigation', () => {
  test('[UI-03] bottom tab bar is shown on mobile widths', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await page.goto('/');

    // Mobile: tabs at the bottom, top bar reduced (no navigation, search as an icon).
    await expect(tabBar(page)).toBeVisible();
    for (const entry of ENTRIES) {
      await expect(tabBar(page).getByRole('link', { name: entry })).toBeVisible();
    }
    await expect(tabBar(page).getByRole('link', { name: 'Home' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const box = await tabBar(page).boundingBox();
    expect(box?.y !== undefined && box.y + box.height).toBe(MOBILE.height);
    await expect(topBarNav(page)).toBeHidden();
    await expect(page.getByRole('searchbox', { name: 'Search' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Open search' })).toBeVisible();
    // The tab bar never hides the end of the page.
    const footer = await page.getByRole('contentinfo').boundingBox();
    expect(footer !== null && box !== null && footer.y + footer.height <= box.y).toBe(true);

    // Wide screen: the top bar carries the navigation and the search, no tab bar.
    await page.setViewportSize(DESKTOP);
    await expect(tabBar(page)).toBeHidden();
    await expect(topBarNav(page)).toBeVisible();
    for (const entry of ENTRIES) {
      await expect(topBarNav(page).getByRole('link', { name: entry })).toBeVisible();
    }
    await expect(page.getByRole('searchbox', { name: 'Search' })).toBeVisible();
  });

  test('[UI-04] slash focuses search except while typing', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/');
    const search = page.getByRole('searchbox', { name: 'Search' });

    await page.locator('body').click();
    await page.keyboard.press('/');
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('');

    // Typing in the search: the slash is a character.
    await page.keyboard.type('fate/zero');
    await expect(search).toHaveValue('fate/zero');

    // Submitting opens the search page with the query.
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/discover\?q=fate%2Fzero$/);
  });

  test('[UI-04] slash opens the full-screen search on mobile', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await page.goto('/');
    await page.locator('body').click();
    await page.keyboard.press('/');
    const dialog = page.getByRole('dialog', { name: 'Search' });
    await expect(dialog.getByRole('searchbox', { name: 'Search' })).toBeFocused();
  });

  for (const { locale, links } of [
    {
      locale: 'en-US',
      links: ['Legal notice', 'Privacy', 'Terms of use', 'Sources and attributions'],
    },
    {
      locale: 'fr-FR',
      links: [
        'Mentions légales',
        'Confidentialité',
        "Conditions d'utilisation",
        'Sources et attributions',
      ],
    },
  ]) {
    test.describe(locale, () => {
      test.use({ locale });

      test('[LEG-05] legal links are reachable from every page', async ({ page }) => {
        const hrefs = ['/legal/notice', '/legal/privacy', '/legal/terms', '/sources'];
        // Every page shares the root layout: the home, a page of the navigation and a missing page.
        for (const path of ['/', '/list', '/no-such-page']) {
          for (const viewport of [DESKTOP, MOBILE]) {
            await page.setViewportSize(viewport);
            await page.goto(path);
            const footer = page.getByRole('contentinfo');
            for (const [index, name] of links.entries()) {
              const link = footer.getByRole('link', { name });
              await link.scrollIntoViewIfNeeded();
              await expect(link).toBeVisible();
              await expect(link).toHaveAttribute('href', hrefs[index] ?? '');
            }
          }
        }
      });
    });
  }
});
