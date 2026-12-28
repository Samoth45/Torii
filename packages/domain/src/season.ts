// Anime seasons (DISC-03, DISC-06): calendar quarters, winter from January to March of its own
// year, as the dataset numbers them. The current season is read in UTC, so the server and every
// browser agree on it. The instant is an argument: no clock here.
import type { Season } from '@torii/shared';

export interface AnimeSeason {
  readonly year: number;
  readonly season: Season;
}

const SEASONS = ['winter', 'spring', 'summer', 'fall'] as const satisfies readonly Season[];

/** The season of an instant (epoch milliseconds). */
export const seasonAt = (now: number): AnimeSeason => {
  const date = new Date(now);
  const season = SEASONS[Math.floor(date.getUTCMonth() / 3)] ?? 'winter';
  return { year: date.getUTCFullYear(), season };
};

export const previousSeason = ({ year, season }: AnimeSeason): AnimeSeason => {
  const before = SEASONS[SEASONS.indexOf(season) - 1];
  return before === undefined ? { year: year - 1, season: 'fall' } : { year, season: before };
};

export const nextSeason = ({ year, season }: AnimeSeason): AnimeSeason => {
  const after = SEASONS[SEASONS.indexOf(season) + 1];
  return after === undefined ? { year: year + 1, season: 'winter' } : { year, season: after };
};

export const isSameSeason = (a: AnimeSeason, b: AnimeSeason): boolean =>
  a.year === b.year && a.season === b.season;
