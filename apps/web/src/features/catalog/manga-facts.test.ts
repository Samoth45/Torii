import { describe, expect, it } from 'vitest';

import { mangaDescription, mangaFacts } from './manga-facts';
import { mangaDetailsFixture, partialMangaDetailsFixture } from './manga-details.fixtures';

describe('facts of the manga page', () => {
  it('[CAT-02] manga details page shows status, demographic and authors', () => {
    expect(mangaFacts(mangaDetailsFixture)).toEqual([
      { key: 'status', status: 'completed' },
      { key: 'demographic', demographic: 'shounen' },
      { key: 'year', year: 2020 },
      { key: 'chapters', count: 140 },
      { key: 'authors', people: mangaDetailsFixture.authors },
      { key: 'artists', people: mangaDetailsFixture.artists },
      { key: 'rating', rating: 8.91 },
    ]);
  });

  it('[CAT-03] missing fields are omitted', () => {
    expect(mangaFacts(partialMangaDetailsFixture)).toEqual([]);
  });
});

describe('description of the manga page', () => {
  const descriptions = { en: 'English text', fr: 'Texte français', 'ja-ro': 'Romaji' };

  it('[LANG-03] description in the interface language when it exists', () => {
    expect(mangaDescription(descriptions, 'fr')).toEqual({
      text: 'Texte français',
      language: 'fr',
    });
    expect(mangaDescription(descriptions, 'en')).toEqual({ text: 'English text', language: 'en' });
  });

  it('[LANG-03] description falls back to the other interface language', () => {
    expect(mangaDescription({ en: 'English text' }, 'fr')).toEqual({
      text: 'English text',
      language: 'en',
    });
    expect(mangaDescription({ fr: 'Texte' }, 'en')).toEqual({ text: 'Texte', language: 'fr' });
  });

  it('[LANG-03] no description outside the interface languages, blank ones ignored', () => {
    expect(mangaDescription({ 'ja-ro': 'Romaji' }, 'fr')).toBeNull();
    expect(mangaDescription({ fr: '  ', en: 'English text' }, 'fr')).toEqual({
      text: 'English text',
      language: 'en',
    });
  });
});
