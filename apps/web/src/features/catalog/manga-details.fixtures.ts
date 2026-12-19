// Made-up catalog answers for the unit tests of the manga page (not real MangaDex data).
import type { MangaDetails } from '@torii/shared';

export const mangaDetailsFixture: MangaDetails = {
  id: '5a6b7c8d-9e0f-5a1b-8c2d-3e4f5a6b7c8d',
  mangadexId: 'b0b721ff-c388-4486-aa0f-c2b0bb321512',
  mediaType: 'manga',
  defaultTitle: 'Sousou no Frieren',
  titles: { en: "Frieren: Beyond Journey's End", fr: 'Frieren' },
  imageUrl: '/img/md/AAAAAAAAAAAAAAAAAAAAAA/b0b721ff-c388-4486-aa0f-c2b0bb321512/cover.jpg.256.jpg',
  largeImageUrl:
    '/img/md/AAAAAAAAAAAAAAAAAAAAAA/b0b721ff-c388-4486-aa0f-c2b0bb321512/cover.jpg.512.jpg',
  year: 2020,
  total: 140,
  tags: ['adventure', 'fantasy', 'drama'],
  contentRating: 'safe',
  state: 'active',
  updatedAt: 1_765_000_000_000,
  descriptions: { en: 'An elf outlives her companions.', fr: 'Une elfe survit à ses compagnons.' },
  status: 'completed',
  demographic: 'shounen',
  originalLanguage: 'ja',
  authors: [{ id: 'f5d2a6e1-3b4c-4d5e-8f6a-7b8c9d0e1f2a', name: 'Yamada Kanehito' }],
  artists: [{ id: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', name: 'Abe Tsukasa' }],
  rating: 8.91,
  officialLinks: [
    { key: 'engtl', url: 'https://www.viz.com/frieren', domain: 'viz.com' },
    { key: 'bw', url: 'https://bookwalker.jp/series/228342/', domain: 'bookwalker.jp' },
  ],
  attribution: 'mangadex',
};

/** MangaDex knows the title only. */
export const partialMangaDetailsFixture: MangaDetails = {
  id: '6b7c8d9e-0f1a-5b2c-9d3e-4f5a6b7c8d9e',
  mangadexId: 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f',
  mediaType: 'manga',
  defaultTitle: 'Obscure Oneshot',
  tags: [],
  contentRating: 'safe',
  state: 'active',
  updatedAt: 1_765_000_000_000,
  descriptions: {},
  authors: [],
  artists: [],
  officialLinks: [],
  attribution: 'mangadex',
};
