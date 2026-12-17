// Reading of MangaDex responses (specs 6.3, V-07). Unknown fields are ignored; a field of an
// unexpected shape reads as absent rather than failing the whole work. The content rating is kept
// with `pornographic` so that the adapter can reject it (D-40).
import { contentRatingSchema, mangaDemographicSchema } from '@torii/shared';
import type { ContentRating } from '@torii/shared';
import { z } from 'zod';

import type {
  MangaPerson,
  MangaRecord,
  MangaTag,
  OfficialLink,
} from '../../application/ports/manga-source.js';

/** All the ratings MangaDex knows: `pornographic` is read only to be rejected. */
export type MangaDexContentRating = ContentRating | 'pornographic';

const localized = z.record(z.string(), z.string());
/** MangaDex sends `[]` for an empty object in some fields (`description`, `links`). */
const localizedOrEmpty = z
  .union([localized, z.array(z.unknown())])
  .nullish()
  .transform((value) =>
    value === null || value === undefined || Array.isArray(value) ? {} : value,
  )
  .catch({});

const relationshipSchema = z.object({
  id: z.string(),
  type: z.string(),
  attributes: z.record(z.string(), z.unknown()).nullish(),
});

export const tagSchema = z.object({
  id: z.string(),
  attributes: z.object({ name: localized, group: z.string() }),
});

const statusSchema = z.enum(['ongoing', 'completed', 'hiatus', 'cancelled']);

export const mangaSchema = z.object({
  id: z.uuid(),
  type: z.literal('manga'),
  attributes: z.object({
    title: localized,
    altTitles: z.array(localized).catch([]).default([]),
    description: localizedOrEmpty,
    links: localizedOrEmpty,
    officialLinks: localizedOrEmpty,
    originalLanguage: z.string().nullish().catch(null),
    lastChapter: z.string().nullish().catch(null),
    publicationDemographic: mangaDemographicSchema.nullish().catch(null),
    status: statusSchema.nullish().catch(null),
    year: z.number().int().nullish().catch(null),
    contentRating: z.union([contentRatingSchema, z.literal('pornographic')]),
    tags: z.array(tagSchema).catch([]).default([]),
  }),
  relationships: z.array(relationshipSchema).catch([]).default([]),
});

export type MangaDexManga = z.infer<typeof mangaSchema>;

/** `{ result, data }` of `GET /manga/{id}`. */
export const mangaEntitySchema = z.object({ data: z.unknown() });

/** `{ result, data[], total }` of `GET /manga`. Items are parsed one by one. */
export const mangaListSchema = z.object({
  data: z.array(z.unknown()),
  total: z.number().int().nonnegative(),
});

export const authorEntitySchema = z.object({
  data: z.object({
    id: z.uuid(),
    type: z.literal('author'),
    attributes: z.object({ name: z.string() }),
  }),
});

/** `GET /statistics/manga?manga[]=…` (V-07 § 3.1). */
export const statisticsSchema = z.object({
  statistics: z.record(
    z.string(),
    z.object({
      rating: z.object({ bayesian: z.number().nullish() }).nullish().catch(null),
    }),
  ),
});

// --- Official links (DISPO-03, V-07 § 5, E-46) ---

/** Keys of `links` holding a full URL of an official edition or shop. */
const URL_LINK_KEYS = ['engtl', 'raw', 'amz', 'ebj', 'cdj'] as const;
/** `bw` is a BookWalker path, to prefix. */
const BOOKWALKER_PREFIX = 'https://bookwalker.jp/';

const isOfficialUrl = (value: string): boolean => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase();
  return url.protocol === 'https:' && host !== 'mangadex.org' && !host.endsWith('.mangadex.org');
};

/**
 * Official links only: `engtl`, `raw`, `amz`, `ebj`, `cdj`, `bw` (prefixed) and the values of
 * `officialLinks`; https only, mangadex.org excluded; any other key (databases, `bl`, unknown keys)
 * is ignored. Each URL once.
 */
export const officialLinksOf = (
  links: Readonly<Record<string, string>>,
  officialLinks: Readonly<Record<string, string>>,
): OfficialLink[] => {
  const candidates: OfficialLink[] = [];
  for (const key of URL_LINK_KEYS) {
    const value = links[key];
    if (value !== undefined) candidates.push({ key, url: value.trim() });
  }
  const bookWalker = links.bw?.trim();
  if (bookWalker !== undefined && bookWalker !== '') {
    candidates.push({ key: 'bw', url: `${BOOKWALKER_PREFIX}${bookWalker.replace(/^\/+/, '')}` });
  }
  for (const [key, value] of Object.entries(officialLinks)) {
    candidates.push({ key, url: value.trim() });
  }
  const seen = new Set<string>();
  return candidates.filter(({ url }) => {
    if (!isOfficialUrl(url) || seen.has(url)) return false;
    seen.add(url);
    return true;
  });
};

// --- Work ---

/** A cover `fileName` is a UUID plus an extension: anything else is not put in a relay path. */
const COVER_FILE = /^[A-Za-z0-9-]+\.(?:jpe?g|png|gif|webp)$/i;

const stringAttribute = (
  attributes: Readonly<Record<string, unknown>> | null | undefined,
  name: string,
): string | undefined => {
  const value = attributes?.[name];
  return typeof value === 'string' ? value : undefined;
};

const peopleOf = (manga: MangaDexManga, type: 'author' | 'artist'): MangaPerson[] =>
  manga.relationships.flatMap((relation) => {
    if (relation.type !== type) return [];
    const name = stringAttribute(relation.attributes, 'name');
    return name === undefined ? [] : [{ id: relation.id, name }];
  });

const coverFileOf = (manga: MangaDexManga): string | null => {
  const cover = manga.relationships.find((relation) => relation.type === 'cover_art');
  const fileName = stringAttribute(cover?.attributes, 'fileName');
  return fileName !== undefined && COVER_FILE.test(fileName) ? fileName : null;
};

/** Main title first, then the first alternative title of each other language. */
const titlesOf = (manga: MangaDexManga): Record<string, string> => {
  const titles: Record<string, string> = {};
  for (const entry of [manga.attributes.title, ...manga.attributes.altTitles]) {
    for (const [language, title] of Object.entries(entry)) {
      if (!(language in titles) && title.trim() !== '') titles[language] = title;
    }
  }
  return titles;
};

/**
 * Known total of chapters (CAT-02 CA2, LIST-03 CA2): `lastChapter` of a completed work, when it is
 * a positive integer. A running work, an empty or decimal value (`12.5`) give no total: progress
 * then has no upper bound.
 */
export const chapterCountOf = (
  status: string | null | undefined,
  lastChapter: string | null | undefined,
): number | null => {
  if (status !== 'completed' || lastChapter === null || lastChapter === undefined) return null;
  const value = lastChapter.trim();
  if (!/^\d+$/.test(value)) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) && count > 0 ? count : null;
};

export const toMangaTag = (tag: z.infer<typeof tagSchema>): MangaTag => ({
  id: tag.id,
  name: tag.attributes.name.en ?? Object.values(tag.attributes.name)[0] ?? tag.id,
  group: tag.attributes.group,
});

const tagsOf = (manga: MangaDexManga): MangaTag[] => manga.attributes.tags.map(toMangaTag);

/** `{ result, data[] }` of `GET /manga/tag`. A tag that cannot be read is left out. */
export const tagListSchema = z.object({ data: z.array(z.unknown()) });

const MAL_ID = /^\d+$/;

/** A MangaDex work as read, its rating still unfiltered. Undefined when it cannot be read. */
export interface ParsedManga {
  readonly rating: MangaDexContentRating;
  /** Present only when the rating is not pornographic. */
  readonly record?: MangaRecord;
}

export const parseManga = (value: unknown): ParsedManga | undefined => {
  const parsed = mangaSchema.safeParse(value);
  if (!parsed.success) return undefined;
  const manga = parsed.data;
  const rating = manga.attributes.contentRating;
  // A pornographic work is not even turned into a record (SRC-05 CA3).
  if (rating === 'pornographic') return { rating };
  const titles = titlesOf(manga);
  const defaultTitle = Object.values(manga.attributes.title)[0] ?? Object.values(titles)[0];
  if (defaultTitle === undefined) return undefined;
  const malId = manga.attributes.links.mal?.trim();
  const record: MangaRecord = {
    id: manga.id,
    defaultTitle,
    titles,
    descriptions: manga.attributes.description,
    contentRating: rating,
    status: manga.attributes.status ?? null,
    demographic: manga.attributes.publicationDemographic ?? null,
    year: manga.attributes.year ?? null,
    originalLanguage: manga.attributes.originalLanguage ?? null,
    chapterCount: chapterCountOf(manga.attributes.status, manga.attributes.lastChapter),
    tags: tagsOf(manga),
    authors: peopleOf(manga, 'author'),
    artists: peopleOf(manga, 'artist'),
    malId: malId !== undefined && MAL_ID.test(malId) ? malId : null,
    officialLinks: officialLinksOf(manga.attributes.links, manga.attributes.officialLinks),
    coverFile: coverFileOf(manga),
  };
  return { rating, record };
};

/** Bayesian rating rounded to 2 decimals (E-49). */
export const roundRating = (bayesian: number): number => Math.round(bayesian * 100) / 100;
