import { describe, expect, it } from 'vitest';

import { isSameSeason, nextSeason, previousSeason, seasonAt } from './season.js';

describe('anime seasons', () => {
  it('[DISC-03] current season follows the calendar quarters in UTC', () => {
    expect(seasonAt(Date.UTC(2026, 0, 1))).toEqual({ year: 2026, season: 'winter' });
    expect(seasonAt(Date.UTC(2026, 3, 1) - 1)).toEqual({ year: 2026, season: 'winter' });
    expect(seasonAt(Date.UTC(2026, 3, 1))).toEqual({ year: 2026, season: 'spring' });
    expect(seasonAt(Date.UTC(2026, 6, 15))).toEqual({ year: 2026, season: 'summer' });
    expect(seasonAt(Date.UTC(2027, 0, 1) - 1)).toEqual({ year: 2026, season: 'fall' });
  });

  it('[DISC-03] previous and next seasons cross the year', () => {
    expect(previousSeason({ year: 2027, season: 'winter' })).toEqual({
      year: 2026,
      season: 'fall',
    });
    expect(nextSeason({ year: 2026, season: 'fall' })).toEqual({ year: 2027, season: 'winter' });
    expect(previousSeason({ year: 2026, season: 'fall' })).toEqual({
      year: 2026,
      season: 'summer',
    });
    const spring = { year: 2026, season: 'spring' } as const;
    expect(isSameSeason(nextSeason(previousSeason(spring)), spring)).toBe(true);
    expect(isSameSeason(spring, { year: 2027, season: 'spring' })).toBe(false);
  });
});
