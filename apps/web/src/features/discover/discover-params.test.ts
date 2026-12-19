import { describe, expect, it } from 'vitest';

import {
  chipsOf,
  discoverHref,
  parseDiscoverParams,
  resetFilters,
  searchApiPath,
  withType,
  withoutChip,
} from './discover-params';
import type { DiscoverState } from './discover-params';

const EMPTY: DiscoverState = parseDiscoverParams({});

const FULL: DiscoverState = {
  ...EMPTY,
  q: 'frieren',
  type: 'anime',
  genres: ['fantasy', 'adventure'],
  exclude: ['romance'],
  status: 'finished',
  format: 'tv',
  year: 2023,
  season: 'fall',
  studio: 'madhouse',
  sort: 'year',
};

const fromHref = (href: string): DiscoverState => {
  const url = new URL(href, 'http://torii.test');
  const params: Record<string, string | string[]> = {};
  for (const key of new Set(url.searchParams.keys())) {
    const values = url.searchParams.getAll(key);
    params[key] = values.length === 1 ? values[0]! : values;
  }
  return parseDiscoverParams(params);
};

describe('state of the Discover page in the URL', () => {
  it('[DISC-02] search state is shareable by URL', () => {
    expect(discoverHref(FULL)).toBe(
      '/discover?q=frieren&type=anime&genres=fantasy&genres=adventure&exclude=romance' +
        '&status=finished&format=tv&year=2023&season=fall&studio=madhouse&sort=year',
    );
    expect(fromHref(discoverHref(FULL))).toEqual(FULL);
    // Defaults stay out of the URL.
    expect(discoverHref(EMPTY)).toBe('/discover');
    expect(EMPTY).toMatchObject({ type: 'all', genres: [], exclude: [], sort: undefined });
  });

  it('[DISC-02] an edited URL never fails: invalid values are dropped', () => {
    expect(
      parseDiscoverParams({
        q: '  ',
        type: 'novel',
        status: 'airing',
        year: '19',
        genres: ['  Fantasy ', 'fantasy', ''],
        sort: 'relevance',
        page: '3',
      }),
    ).toEqual({ ...EMPTY, genres: ['fantasy'] });
    // `relevance` needs a query (4.3).
    expect(parseDiscoverParams({ q: 'berserk', sort: 'relevance' }).sort).toBe('relevance');
    // At most 10 tags per list (4.3).
    const many = Array.from({ length: 12 }, (_, i) => `tag ${String(i)}`);
    expect(parseDiscoverParams({ genres: many }).genres).toHaveLength(10);
  });

  it('[DISC-02] filters of the other media type are dropped', () => {
    const manga = withType({ ...FULL, demographic: 'seinen' }, 'manga');
    expect(manga).toMatchObject({ type: 'manga', demographic: 'seinen', genres: FULL.genres });
    expect(manga.format).toBeUndefined();
    expect(manga.season).toBeUndefined();
    expect(manga.studio).toBeUndefined();
    expect(withType({ ...FULL, demographic: 'seinen' }, 'anime').demographic).toBeUndefined();
    expect(parseDiscoverParams({ type: 'manga', format: 'tv' }).format).toBeUndefined();
  });

  it('[DISC-02] active filters are chips that can be removed one by one or reset', () => {
    expect(chipsOf(FULL).map((chip) => chip.id)).toEqual([
      'genres:fantasy',
      'genres:adventure',
      'exclude:romance',
      'status',
      'format',
      'year',
      'season',
      'studio',
    ]);
    expect(withoutChip(FULL, 'genres:fantasy').genres).toEqual(['adventure']);
    expect(withoutChip(FULL, 'studio').studio).toBeUndefined();
    // Reset keeps the query, the type and the sort.
    expect(resetFilters(FULL)).toEqual({ ...EMPTY, q: 'frieren', type: 'anime', sort: 'year' });
  });

  it('[DISC-02] the API reads one block and one page of the same search', () => {
    expect(searchApiPath({ ...FULL, type: 'all' }, { type: 'manga', page: 2 })).toBe(
      '/api/catalog/search?q=frieren&type=manga&genres=fantasy&genres=adventure' +
        '&exclude=romance&status=finished&format=tv&year=2023&season=fall&studio=madhouse' +
        '&sort=year&page=2',
    );
    expect(searchApiPath(EMPTY)).toBe('/api/catalog/search');
  });
});
