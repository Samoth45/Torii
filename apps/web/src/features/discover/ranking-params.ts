// State of the anime ranking (DISC-04): format and year, in the URL only, read one by one like the
// search (`discover-params.ts`): a value the API would refuse is dropped, never an error page.
import { animeRankingQuerySchema } from '@torii/shared';
import type { AnimeFormat } from '@torii/shared';

import { rankingHref } from '../navigation/routes';
import type { SearchParams } from './discover-params';

export type AnimeRankingState = {
  readonly format: AnimeFormat | undefined;
  readonly year: number | undefined;
};

export const parseAnimeRankingParams = (params: SearchParams): AnimeRankingState => {
  const first = (key: string) => {
    const value = params[key];
    return typeof value === 'string' ? value : value?.[0];
  };
  const read = (query: Record<string, string | undefined>) => {
    const parsed = animeRankingQuerySchema.safeParse(query);
    return parsed.success ? parsed.data : undefined;
  };
  return {
    format: read({ format: first('format') })?.format,
    year: read({ year: first('year') })?.year,
  };
};

const withQuery = (path: string, state: AnimeRankingState, page?: number): string => {
  const query = new URLSearchParams();
  if (state.format !== undefined) query.set('format', state.format);
  if (state.year !== undefined) query.set('year', String(state.year));
  if (page !== undefined && page > 1) query.set('page', String(page));
  const search = query.toString();
  return search === '' ? path : `${path}?${search}`;
};

/** The ranking page of a state (`/discover/rankings/anime?format=movie`). */
export const animeRankingHref = (state: AnimeRankingState): string =>
  withQuery(rankingHref('anime'), state);

/** `GET /api/anime/rankings` for one page of the ranking. */
export const animeRankingApiPath = (state: AnimeRankingState, page = 1): string =>
  withQuery('/api/anime/rankings', state, page);

/** `GET /api/manga/rankings` for one page of the ranking. */
export const mangaRankingApiPath = (page = 1): string =>
  page > 1 ? `/api/manga/rankings?page=${String(page)}` : '/api/manga/rankings';
