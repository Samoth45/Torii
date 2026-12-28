import { describe, expect, it } from 'vitest';

import {
  animeRankingApiPath,
  animeRankingHref,
  mangaRankingApiPath,
  parseAnimeRankingParams,
} from './ranking-params';

describe('anime ranking state', () => {
  it('[DISC-04] format and year filters live in the URL and reach the API', () => {
    const state = parseAnimeRankingParams({ format: 'movie', year: '2016' });
    expect(state).toEqual({ format: 'movie', year: 2016 });
    expect(animeRankingHref(state)).toBe('/discover/rankings/anime?format=movie&year=2016');
    expect(animeRankingApiPath(state, 3)).toBe('/api/anime/rankings?format=movie&year=2016&page=3');
    expect(animeRankingApiPath(parseAnimeRankingParams({}))).toBe('/api/anime/rankings');
  });

  it('[DISC-04] an invalid filter is dropped without the other one', () => {
    expect(parseAnimeRankingParams({ format: 'vhs', year: '2016' })).toEqual({
      format: undefined,
      year: 2016,
    });
    expect(parseAnimeRankingParams({ format: ['tv', 'ova'], year: '20' })).toEqual({
      format: 'tv',
      year: undefined,
    });
  });

  it('[DISC-05] manga ranking pages', () => {
    expect(mangaRankingApiPath()).toBe('/api/manga/rankings');
    expect(mangaRankingApiPath(2)).toBe('/api/manga/rankings?page=2');
  });
});
