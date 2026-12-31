import { describe, expect, it } from 'vitest';

import { animeDetailsFixture, partialAnimeDetailsFixture } from './anime-details.fixtures';
import { animeFacts } from './anime-facts';

describe('facts of the anime page', () => {
  it('[CAT-01] every known field of the dataset is listed, in order', () => {
    expect(animeFacts(animeDetailsFixture)).toEqual([
      { key: 'format', format: 'tv' },
      { key: 'episodes', count: 28 },
      { key: 'duration', minutes: 24 },
      { key: 'status', status: 'finished' },
      { key: 'season', season: 'fall', year: 2023 },
      { key: 'studios', studios: [{ slug: 'madhouse', name: 'Madhouse' }] },
      { key: 'producers', names: ['Aniplex', 'Toho'] },
      { key: 'score', score: 9.1 },
    ]);
  });

  it('[CAT-01] missing fields are omitted', () => {
    expect(animeFacts(partialAnimeDetailsFixture)).toEqual([]);
    // `unknown` values of the dataset count as missing, never shown as such.
    expect(
      animeFacts({ ...partialAnimeDetailsFixture, format: 'unknown', status: 'unknown' }),
    ).toEqual([]);
  });

  it('[CAT-01] a year without season is shown alone, a season without year is omitted', () => {
    expect(animeFacts({ ...partialAnimeDetailsFixture, year: 1998 })).toEqual([
      { key: 'season', year: 1998 },
    ]);
    expect(animeFacts({ ...partialAnimeDetailsFixture, season: 'spring' })).toEqual([]);
  });

  it('[CAT-03] an episode shorter than a minute still shows a duration', () => {
    expect(animeFacts({ ...partialAnimeDetailsFixture, durationSeconds: 30 })).toEqual([
      { key: 'duration', minutes: 1 },
    ]);
  });
});
