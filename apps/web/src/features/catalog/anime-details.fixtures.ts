// Made-up catalog answers for the unit tests of the work page (not real source data).
import type { AnimeDetails, AnimeEnrichment, WorkSummary } from '@torii/shared';

const related: WorkSummary = {
  id: '6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b',
  mediaType: 'anime',
  defaultTitle: 'Sousou no Frieren 2nd Season',
  imageUrl: 'https://cdn.myanimelist.net/images/anime/0/2.jpg',
  format: 'tv',
  tags: [],
  contentRating: 'safe',
  state: 'active',
  updatedAt: 1_765_000_000_000,
};

export const animeDetailsFixture: AnimeDetails = {
  id: '0b4a3d4e-5f00-4a5b-8b52-5f5f0d1f7a01',
  mediaType: 'anime',
  defaultTitle: 'Sousou no Frieren',
  titles: { en: "Frieren: Beyond Journey's End" },
  imageUrl: 'https://cdn.myanimelist.net/images/anime/0/1.jpg',
  format: 'tv',
  total: 28,
  durationSeconds: 1440,
  year: 2023,
  season: 'fall',
  tags: ['adventure', 'fantasy'],
  contentRating: 'safe',
  state: 'active',
  updatedAt: 1_765_000_000_000,
  synonyms: [],
  status: 'finished',
  studios: [{ slug: 'madhouse', name: 'Madhouse' }],
  producers: ['Aniplex', 'Toho'],
  score: 9.1,
  relations: [{ type: null, work: related }],
};

/** The dataset knows the title only. */
export const partialAnimeDetailsFixture: AnimeDetails = {
  id: '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
  mediaType: 'anime',
  defaultTitle: 'Obscure OVA',
  tags: [],
  contentRating: 'safe',
  state: 'active',
  updatedAt: 1_765_000_000_000,
  synonyms: [],
  studios: [],
  producers: [],
  relations: [],
};

export const relatedWorkFixture = related;

export const enrichmentFixture: AnimeEnrichment = {
  titles: { en: "Frieren: Beyond Journey's End", fr: 'Frieren' },
  synopsis: { text: 'Une elfe survit à ses compagnons.', language: 'fr' },
  bannerUrl: 'https://image.tmdb.org/t/p/original/banner.jpg',
  typedRelations: [
    { type: 'sequel', mediaType: 'anime', name: 'Frieren Season 2', workId: related.id },
    { type: 'adaptation', mediaType: 'manga', name: 'Sousou no Frieren', workId: null },
  ],
  characters: [{ name: 'Frieren', role: 'main' }],
  staff: [{ name: 'Saitou, Keiichirou', positions: ['Director'] }],
  availability: {
    country: 'FR',
    providers: [
      { id: 283, name: 'Crunchyroll', logoUrl: null, offers: ['flatrate'] },
      { id: 2, name: 'Apple TV', logoUrl: null, offers: ['rent', 'buy'] },
    ],
    seriesFallback: false,
    link: 'https://www.themoviedb.org/tv/209867/watch?locale=FR',
  },
  availabilityStatus: 'listed',
  attributions: [
    { source: 'myanimelist', via: 'tenrai', blocks: ['titles', 'characters', 'staff'] },
    { source: 'tmdb', blocks: ['synopsis', 'bannerUrl'] },
    { source: 'justwatch', via: 'tmdb', blocks: ['availability'] },
  ],
};
