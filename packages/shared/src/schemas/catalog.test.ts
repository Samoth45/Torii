import { describe, expect, it } from 'vitest';

import {
  SEARCH_MAX_PAGE,
  SEARCH_MAX_TAGS,
  animeDetailsSchema,
  animeEnrichmentQuerySchema,
  catalogSearchQuerySchema,
  mangaAuthorQuerySchema,
  mangaDetailsSchema,
  officialLinkSchema,
  animeRankingQuerySchema,
  mangaRankingQuerySchema,
  popularQuerySchema,
  popularResponseSchema,
} from './catalog.js';

const parse = (query: Record<string, unknown>) => catalogSearchQuerySchema.safeParse(query);
const failingPaths = (query: Record<string, unknown>) =>
  parse(query).error?.issues.map((issue) => issue.path.join('.'));

describe('catalogSearchQuerySchema', () => {
  it('[DISC-02] filters are parsed together from the query string', () => {
    expect(
      parse({
        q: '  steins gate ',
        type: 'anime',
        format: 'tv',
        status: 'finished',
        year: '2011',
        season: 'spring',
        genres: [' Sci-Fi ', 'time  travel'],
        exclude: 'Romance',
        studio: 'White Fox',
        page: '2',
        erotica: '1',
      }).data,
    ).toEqual({
      q: 'steins gate',
      type: 'anime',
      format: 'tv',
      status: 'finished',
      year: 2011,
      season: 'spring',
      genres: ['sci-fi', 'time travel'],
      exclude: ['romance'],
      studio: 'White Fox',
      sort: 'relevance',
      page: 2,
      erotica: true,
    });
  });

  it('[DISC-02] defaults: all types, page 1, score order without a query, erotica hidden', () => {
    expect(parse({}).data).toEqual({
      type: 'all',
      genres: [],
      exclude: [],
      sort: 'score',
      page: 1,
      erotica: false,
    });
    expect(parse({ q: '   ' }).data?.sort).toBe('score');
  });

  it('[DISC-02] relevance order without a query is refused', () => {
    expect(failingPaths({ sort: 'relevance' })).toEqual(['sort']);
    expect(parse({ q: 'k', sort: 'relevance' }).success).toBe(true);
  });

  it('[DISC-02] tags, pages and values out of bounds are refused', () => {
    const tags = Array.from({ length: SEARCH_MAX_TAGS + 1 }, (_, index) => `tag ${index}`);
    expect(failingPaths({ genres: tags })).toEqual(['genres']);
    expect(failingPaths({ exclude: tags })).toEqual(['exclude']);
    expect(parse({ genres: tags.slice(1) }).success).toBe(true);
    expect(failingPaths({ page: String(SEARCH_MAX_PAGE + 1) })).toEqual(['page']);
    expect(failingPaths({ page: '0' })).toEqual(['page']);
    expect(failingPaths({ page: '-1' })).toEqual(['page']);
    expect(failingPaths({ year: '20x1' })).toEqual(['year']);
    expect(failingPaths({ format: 'TV' })).toEqual(['format']);
    expect(failingPaths({ genres: '  ' })).toEqual(['genres.0']);
  });
});

describe('animeDetailsSchema', () => {
  it('[CAT-01] details omit missing values instead of sending null', () => {
    const details = {
      id: '0190a8b2-7c3e-7f00-8000-000000000001',
      mediaType: 'anime',
      defaultTitle: 'Synthetic',
      tags: [],
      contentRating: 'safe',
      state: 'active',
      updatedAt: 0,
      synonyms: [],
      studios: [],
      producers: [],
      relations: [],
    };
    expect(animeDetailsSchema.safeParse(details).success).toBe(true);
    expect(animeDetailsSchema.safeParse({ ...details, year: null }).success).toBe(false);
  });
});

describe('mangaDetailsSchema', () => {
  const details = {
    id: 'b56b9e02-3584-5b0c-971e-159f55f3aa5a',
    mediaType: 'manga',
    mangadexId: '32d76d19-8a05-4db0-9fc2-e0b0648fe9d0',
    defaultTitle: 'Na Honjaman Level-Up',
    tags: ['action'],
    contentRating: 'safe',
    state: 'active',
    updatedAt: 0,
    descriptions: { en: 'Synthetic' },
    authors: [{ id: '0190a8b2-7c3e-7f00-8000-000000000002', name: 'Chugong' }],
    artists: [],
    officialLinks: [],
    attribution: 'mangadex',
  };

  it('[CAT-02] details omit missing values and carry authors and the MangaDex credit', () => {
    expect(mangaDetailsSchema.safeParse(details).success).toBe(true);
    expect(mangaDetailsSchema.safeParse({ ...details, rating: null }).success).toBe(false);
    expect(mangaDetailsSchema.safeParse({ ...details, attribution: undefined }).success).toBe(
      false,
    );
  });

  it('[DISPO-03] an official link is an https url with its domain', () => {
    const link = { key: 'engtl', url: 'https://www.viz.com/x', domain: 'www.viz.com' };
    expect(officialLinkSchema.safeParse(link).success).toBe(true);
    expect(officialLinkSchema.safeParse({ ...link, url: 'http://www.viz.com/x' }).success).toBe(
      false,
    );
  });
});

describe('mangaAuthorQuerySchema', () => {
  it('[CAT-05] author pages sort by year by default, by rating on demand, within page bounds', () => {
    expect(mangaAuthorQuerySchema.parse({})).toEqual({ sort: 'year', page: 1, erotica: false });
    expect(mangaAuthorQuerySchema.parse({ sort: 'rating', page: '3', erotica: '1' })).toEqual({
      sort: 'rating',
      page: 3,
      erotica: true,
    });
    expect(mangaAuthorQuerySchema.safeParse({ sort: 'title' }).success).toBe(false);
    expect(mangaAuthorQuerySchema.safeParse({ page: String(SEARCH_MAX_PAGE + 1) }).success).toBe(
      false,
    );
  });
});

describe('animeEnrichmentQuerySchema', () => {
  const parseEnrichment = (query: Record<string, unknown>) =>
    animeEnrichmentQuerySchema.safeParse(query);

  it('[DISPO-01] the country is an ISO 3166-1 alpha-2 code, lower case upper cased', () => {
    expect(parseEnrichment({ locale: 'fr', country: 'fr' }).data).toEqual({
      locale: 'fr',
      erotica: false,
      country: 'FR',
    });
    expect(parseEnrichment({ locale: 'en' }).data?.country).toBeNull();
    for (const country of ['XX', 'FRA', 'F', '', 'UK']) {
      expect(parseEnrichment({ locale: 'fr', country }).success).toBe(false);
    }
  });
});

describe('ranking and popular queries', () => {
  it('[DISC-04] the anime ranking filters by format and year', () => {
    expect(animeRankingQuerySchema.parse({ format: 'movie', year: '2016' })).toEqual({
      format: 'movie',
      year: 2016,
      page: 1,
      erotica: false,
    });
    expect(animeRankingQuerySchema.safeParse({ format: 'vhs' }).success).toBe(false);
    expect(animeRankingQuerySchema.safeParse({ page: '101' }).success).toBe(false);
  });

  it('[DISC-05] the manga ranking has pages for 10 000 works, no more', () => {
    expect(mangaRankingQuerySchema.parse({ page: '417' })).toEqual({ page: 417, erotica: false });
    expect(mangaRankingQuerySchema.safeParse({ page: '418' }).success).toBe(false);
  });

  it('[DISC-06] a popular answer always names its source', () => {
    expect(popularQuerySchema.safeParse({}).success).toBe(false);
    const anime = { type: 'anime', source: 'anime_dataset', seasons: [], results: [] };
    expect(popularResponseSchema.safeParse(anime).success).toBe(true);
    expect(popularResponseSchema.safeParse({ ...anime, source: 'mangadex' }).success).toBe(false);
    expect(popularResponseSchema.safeParse({ type: 'manga', results: [] }).success).toBe(false);
  });
});
