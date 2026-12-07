import { describe, expect, it } from 'vitest';

import { coverSource, PLACEHOLDER_COVER_URLS } from './cover-image.js';

describe('coverSource', () => {
  it('[CAT-03] missing cover shows the neutral fallback', () => {
    expect(coverSource(null)).toBeNull();
    expect(coverSource(undefined)).toBeNull();
    expect(coverSource('')).toBeNull();
    expect(coverSource('  ')).toBeNull();
  });

  it('[CAT-03] default pictures of the dataset show the neutral fallback', () => {
    // Specs 7.6: the dataset never has an empty picture, it points to these default images.
    expect(PLACEHOLDER_COVER_URLS).toHaveLength(4);
    for (const url of PLACEHOLDER_COVER_URLS) {
      expect(coverSource(url)).toBeNull();
    }
    expect(
      coverSource('https://cdn.anime-planet.com/images/anime/default/default-anime-fall.png'),
    ).toBeNull();
  });

  it('[CAT-03] a real cover is kept', () => {
    const url = 'https://cdn.myanimelist.net/images/anime/10/47347.jpg';
    expect(coverSource(url)).toBe(url);
    expect(coverSource('/img/md/sig/manga/file.256.jpg')).toBe('/img/md/sig/manga/file.256.jpg');
  });
});
