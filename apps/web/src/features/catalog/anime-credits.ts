// Credits of the anime page (CAT-08, LEG-04): the catalog dataset always, then each enrichment
// source that supplied a block shown on the page (the `attributions` of the API). JustWatch is
// credited inside « Où regarder » (DISPO-01 CA2), not here. Texts: `credits.*` of the catalogs.
import type { AnimeEnrichment } from '@torii/shared';

export type CreditKey = 'catalog' | 'myanimelist' | 'tmdb';

export const animeCredits = (enrichment: AnimeEnrichment | null | undefined): CreditKey[] => {
  const credits: CreditKey[] = ['catalog'];
  for (const attribution of enrichment?.attributions ?? []) {
    if (attribution.blocks.length === 0) continue;
    if (attribution.source === 'myanimelist' || attribution.source === 'tmdb') {
      credits.push(attribution.source);
    }
  }
  return [...new Set(credits)];
};
