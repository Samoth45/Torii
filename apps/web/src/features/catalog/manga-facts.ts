// Facts of the manga page (CAT-02): the MangaDex fields that exist, in display order. A missing
// field or an empty list is left out, never shown as « null » or as an empty line (CAT-03). The page
// translates and formats each fact. The chapter count is only given for a completed work (CA2).
import type {
  InterfaceLocale,
  MangaDemographic,
  MangaDetails,
  MangaPerson,
  MangaStatus,
} from '@torii/shared';

export type MangaFact =
  | { readonly key: 'status'; readonly status: MangaStatus }
  | { readonly key: 'demographic'; readonly demographic: MangaDemographic }
  | { readonly key: 'year'; readonly year: number }
  | { readonly key: 'chapters'; readonly count: number }
  | { readonly key: 'authors' | 'artists'; readonly people: readonly MangaPerson[] }
  | { readonly key: 'rating'; readonly rating: number };

export const mangaFacts = (details: MangaDetails): MangaFact[] => {
  const facts: MangaFact[] = [];
  if (details.status !== undefined) facts.push({ key: 'status', status: details.status });
  if (details.demographic !== undefined) {
    facts.push({ key: 'demographic', demographic: details.demographic });
  }
  if (details.year !== undefined) facts.push({ key: 'year', year: details.year });
  if (details.total !== undefined) facts.push({ key: 'chapters', count: details.total });
  if (details.authors.length > 0) facts.push({ key: 'authors', people: details.authors });
  if (details.artists.length > 0) facts.push({ key: 'artists', people: details.artists });
  if (details.rating !== undefined) facts.push({ key: 'rating', rating: details.rating });
  return facts;
};

const OTHER_LOCALE: Record<InterfaceLocale, InterfaceLocale> = { fr: 'en', en: 'fr' };

/**
 * The MangaDex description to show (LANG-03): in the interface language, otherwise in the other
 * interface language (the page then says which). None in either: no description block.
 */
export const mangaDescription = (
  descriptions: Readonly<Record<string, string>>,
  locale: InterfaceLocale,
): { text: string; language: InterfaceLocale } | null => {
  for (const language of [locale, OTHER_LOCALE[locale]]) {
    const text = descriptions[language]?.trim();
    if (text !== undefined && text !== '') return { text, language };
  }
  return null;
};
