// The season of `/discover/seasons/[year]/[season]` (DISC-03). An URL the API would refuse (edited
// by hand) reads as null: the page then opens the current season, never an error.
import type { AnimeSeason } from '@torii/domain';
import { seasonSchema, seasonYearSchema } from '@torii/shared';

export type SeasonRouteParams = { readonly year: string; readonly season: string };

export const parseSeasonParams = ({ year, season }: SeasonRouteParams): AnimeSeason | null => {
  const parsedYear = seasonYearSchema.safeParse(year);
  const parsedSeason = seasonSchema.safeParse(season);
  return parsedYear.success && parsedSeason.success
    ? { year: parsedYear.data, season: parsedSeason.data }
    : null;
};
