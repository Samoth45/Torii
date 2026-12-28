import type { AnimeFormat } from '@torii/shared';
import { describe, expect, it } from 'vitest';

import { currentSeasonHref, seasonHref } from '../navigation/routes';
import { groupByFormat } from './season-groups';
import { parseSeasonParams } from './season-params';

describe('season page', () => {
  it('[DISC-03] current season is shown by default', () => {
    expect(currentSeasonHref(Date.UTC(2026, 11, 28))).toBe('/discover/seasons/2026/fall');
    expect(currentSeasonHref(Date.UTC(2027, 0, 1))).toBe('/discover/seasons/2027/winter');
  });

  it('[DISC-03] a season URL is read back, an invalid one is not a season', () => {
    const fall = { year: 2026, season: 'fall' } as const;
    expect(seasonHref(fall)).toBe('/discover/seasons/2026/fall');
    expect(parseSeasonParams({ year: '2026', season: 'fall' })).toEqual(fall);
    for (const [year, season] of [
      ['2026', 'autumn'],
      ['26', 'fall'],
      ['2101', 'fall'],
      ['', 'winter'],
    ] as const) {
      expect(parseSeasonParams({ year, season })).toBeNull();
    }
  });

  it('[DISC-03] works are grouped by format, TV first, in the order of the API', () => {
    const works: { id: string; format?: AnimeFormat }[] = [
      { id: 'a', format: 'movie' },
      { id: 'b', format: 'tv' },
      { id: 'c' },
      { id: 'd', format: 'tv' },
      { id: 'e', format: 'unknown' },
    ];
    expect(
      groupByFormat(works).map(({ format, works: group }) => [format, group.map(({ id }) => id)]),
    ).toEqual([
      ['tv', ['b', 'd']],
      ['movie', ['a']],
      ['unknown', ['c', 'e']],
    ]);
  });
});
