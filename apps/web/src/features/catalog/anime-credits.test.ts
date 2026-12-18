import { describe, expect, it } from 'vitest';

import { enrichmentFixture } from './anime-details.fixtures';
import { animeCredits } from './anime-credits';

describe('credits of the anime page', () => {
  it('[CAT-08] details show data attributions', () => {
    expect(animeCredits(enrichmentFixture)).toEqual(['catalog', 'myanimelist', 'tmdb']);
  });

  it('[CAT-08] the catalog dataset is credited even without enrichment', () => {
    expect(animeCredits(null)).toEqual(['catalog']);
    expect(
      animeCredits({
        ...enrichmentFixture,
        attributions: [{ source: 'tmdb', blocks: [] }],
      }),
    ).toEqual(['catalog']);
  });
});
