import { describe, expect, it } from 'vitest';

import { currentNavKey, discoverPageHref, discoverPages } from './routes';

describe('navigation routes', () => {
  it('[UI-03] the active entry follows the current route and its sub-pages', () => {
    expect(currentNavKey('/')).toBe('home');
    expect(currentNavKey('/discover')).toBe('discover');
    expect(currentNavKey('/discover/seasons/2026/fall')).toBe('discover');
    expect(currentNavKey('/discover/popular')).toBe('discover');
    expect(currentNavKey('/list')).toBe('list');
    expect(currentNavKey('/stats')).toBe('stats');
    // Pages outside the main navigation, and look-alike prefixes.
    expect(currentNavKey('/anime/42')).toBeUndefined();
    expect(currentNavKey('/legal/notice')).toBeUndefined();
    expect(currentNavKey('/listing')).toBeUndefined();
  });

  it('[UI-03] the discover links lead to the search, the current season, the anime ranking and popular', () => {
    const now = Date.UTC(2026, 11, 28);
    const hrefs = discoverPages.map((page) => discoverPageHref(page, now));
    expect(hrefs).toEqual([
      '/discover',
      '/discover/seasons/2026/fall',
      '/discover/rankings/anime',
      '/discover/popular',
    ]);
    // « Découvrir » stays the active entry of both bars on the four pages.
    expect(hrefs.map(currentNavKey)).toEqual(hrefs.map(() => 'discover'));
  });
});
