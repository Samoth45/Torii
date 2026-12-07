import { describe, expect, it } from 'vitest';

import { currentNavKey } from './routes';

describe('navigation routes', () => {
  it('[UI-03] the active entry follows the current route and its sub-pages', () => {
    expect(currentNavKey('/')).toBe('home');
    expect(currentNavKey('/discover')).toBe('discover');
    expect(currentNavKey('/discover/seasons/2026/fall')).toBe('discover');
    expect(currentNavKey('/list')).toBe('list');
    expect(currentNavKey('/stats')).toBe('stats');
    // Pages outside the main navigation, and look-alike prefixes.
    expect(currentNavKey('/anime/42')).toBeUndefined();
    expect(currentNavKey('/legal/notice')).toBeUndefined();
    expect(currentNavKey('/listing')).toBeUndefined();
  });
});
