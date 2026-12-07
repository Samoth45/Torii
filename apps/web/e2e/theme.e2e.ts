import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// `bg` token of each theme (packages/ui/tokens/tokens.json).
const DARK_BG = 'rgb(15, 15, 17)';
const LIGHT_BG = 'rgb(250, 250, 250)';

// A system set to the light theme: the app must not follow it (UI-01).
test.use({ colorScheme: 'light', locale: 'en-US' });

/** Theme and background painted on the first parse, before any script of the app ran. */
const recordFirstPaint = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      (window as unknown as { firstPaint: unknown }).firstPaint = {
        theme: document.documentElement.dataset['theme'],
        background: getComputedStyle(document.body).backgroundColor,
      };
    });
  });
};

const firstPaint = (page: Page): Promise<unknown> =>
  page.evaluate(() => (window as unknown as { firstPaint: unknown }).firstPaint);

test.describe('theme', () => {
  test('[UI-01] dark theme is the default regardless of system preference', async ({ page }) => {
    await recordFirstPaint(page);
    const response = await page.goto('/');

    expect(await response?.text()).toContain('data-theme="dark"');
    expect(await firstPaint(page)).toEqual({ theme: 'dark', background: DARK_BG });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('body')).toHaveCSS('background-color', DARK_BG);
  });

  test('[UI-01] chosen theme persists without flash', async ({ page, context }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Switch to light theme' }).click();

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('body')).toHaveCSS('background-color', LIGHT_BG);
    await expect
      .poll(async () => (await context.cookies()).find(({ name }) => name === 'theme')?.value)
      .toBe('light');

    // Next visit: the server renders the light theme, so dark is never painted.
    await recordFirstPaint(page);
    const response = await page.reload();
    expect(await response?.text()).toContain('data-theme="light"');
    expect(await firstPaint(page)).toEqual({ theme: 'light', background: LIGHT_BG });
    await expect(page.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible();

    // And back to dark.
    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect
      .poll(async () => (await context.cookies()).find(({ name }) => name === 'theme')?.value)
      .toBe('dark');
  });
});
