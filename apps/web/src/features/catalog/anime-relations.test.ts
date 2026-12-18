import { describe, expect, it } from 'vitest';

import {
  animeDetailsFixture,
  enrichmentFixture,
  relatedWorkFixture,
} from './anime-details.fixtures';
import { animeRelations } from './anime-relations';

describe('relations of the anime page', () => {
  it('[CAT-04] related work in the catalog links to its page', () => {
    const [sequel, adaptation] = animeRelations(
      animeDetailsFixture.relations,
      enrichmentFixture.typedRelations,
    );
    // Typed by the enrichment, with the dataset summary for its cover and titles.
    expect(sequel).toEqual({
      key: `anime:${relatedWorkFixture.id}`,
      type: 'sequel',
      mediaType: 'anime',
      name: 'Frieren Season 2',
      work: relatedWorkFixture,
      href: `/anime/${relatedWorkFixture.id}`,
    });
    // Outside the catalog: no link, never a broken one (CA2).
    expect(adaptation).toMatchObject({ type: 'adaptation', mediaType: 'manga' });
    expect(adaptation?.href).toBeUndefined();
  });

  it('[CAT-04] a manga matched to MangaDex links to its manga page', () => {
    const mangadexId = '4f8c3b0a-3d5b-4c1e-9d2a-5a6b7c8d9e0f';
    const [manga] = animeRelations(
      [],
      [{ type: 'adaptation', mediaType: 'manga', name: 'Frieren', workId: null, mangadexId }],
    );
    expect(manga?.href).toBe(`/manga/${mangadexId}`);
  });

  it('[CAT-04] without enrichment the dataset relations are listed untyped', () => {
    expect(animeRelations(animeDetailsFixture.relations, null)).toEqual([
      {
        key: `anime:${relatedWorkFixture.id}`,
        type: null,
        mediaType: 'anime',
        name: relatedWorkFixture.defaultTitle,
        work: relatedWorkFixture,
        href: `/anime/${relatedWorkFixture.id}`,
      },
    ]);
  });

  it('[CAT-04] dataset relations the enrichment does not know are kept after the typed ones', () => {
    const other = { ...relatedWorkFixture, id: '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d' };
    const items = animeRelations(
      [...animeDetailsFixture.relations, { type: null, work: other }],
      enrichmentFixture.typedRelations,
    );
    expect(items.map((item) => [item.type, item.work?.id])).toEqual([
      ['sequel', relatedWorkFixture.id],
      ['adaptation', undefined],
      [null, other.id],
    ]);
  });
});
