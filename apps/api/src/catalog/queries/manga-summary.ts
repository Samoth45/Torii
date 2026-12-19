// Manga read through the sources module, shaped as API read models (specs 3.2, 4.3, T-306): work
// summary, details and snapshot. A manga's `works.id` is the UUID v5 of its MangaDex id (D-09).
// Missing values are omitted, never null.
import { mangaWorkId, normalizeTag } from '@torii/shared';
import type { MangaDetails, OfficialLink, WorkSummary } from '@torii/shared';

import type { MangaView } from '../../sources/index.js';
import type { MangaSnapshot, MangaWorkRow } from './manga-works.sql.js';
import { isMangaExcludeOnly } from './mangadex-tag-labels.js';

/** French and English titles, the ones a summary carries (LANG-02). */
const summaryTitles = (view: MangaView): { fr?: string; en?: string } | undefined => {
  const { fr, en } = view.titles;
  if (fr === undefined && en === undefined) return undefined;
  return { ...(fr === undefined ? {} : { fr }), ...(en === undefined ? {} : { en }) };
};

/**
 * `state` and `updatedAt` come from our `works` row; a manga in no list has none: it is active and
 * as fresh as this read.
 */
export const toMangaSummary = (
  view: MangaView,
  row: MangaWorkRow | undefined,
  now: number,
): WorkSummary => {
  const titles = summaryTitles(view);
  return {
    id: mangaWorkId(view.id),
    mediaType: 'manga',
    defaultTitle: view.defaultTitle,
    ...(titles === undefined ? {} : { titles }),
    ...(view.cover === null ? {} : { imageUrl: view.cover.small }),
    ...(view.chapterCount === null ? {} : { total: view.chapterCount }),
    ...(view.year === null ? {} : { year: view.year }),
    mangadexId: view.id,
    // Exclude-only tags (loli, shota) never show on a page or a card (T-313).
    tags: [...new Set(view.tags.map((tag) => normalizeTag(tag.name)))].filter(
      (tag) => !isMangaExcludeOnly(tag),
    ),
    contentRating: view.contentRating,
    state: row?.state ?? 'active',
    updatedAt: row?.updatedAt ?? now,
  };
};

/** The domain is shown with each link: they are entered by the MangaDex community (DISPO-03 CA1). */
const withDomain = ({ key, url }: { key: string; url: string }): OfficialLink => ({
  key,
  url,
  domain: new URL(url).hostname,
});

/**
 * `GET /manga/:mangadexId` (CAT-02, DISPO-03). Nothing about chapters but the total of a completed
 * work, no scanlation group, no reading link other than the official ones (CAT-02 CA2).
 */
export const toMangaDetails = (
  view: MangaView,
  row: MangaWorkRow | undefined,
  now: number,
): MangaDetails => ({
  ...toMangaSummary(view, row, now),
  mediaType: 'manga',
  mangadexId: view.id,
  descriptions: { ...view.descriptions },
  ...(view.status === null ? {} : { status: view.status }),
  ...(view.demographic === null ? {} : { demographic: view.demographic }),
  ...(view.originalLanguage === null ? {} : { originalLanguage: view.originalLanguage }),
  ...(view.cover === null ? {} : { largeImageUrl: view.cover.large }),
  authors: view.authors.map(({ id, name }) => ({ id, name })),
  artists: view.artists.map(({ id, name }) => ({ id, name })),
  ...(view.rating === null ? {} : { rating: view.rating }),
  officialLinks: view.officialLinks.map(withDomain),
  attribution: 'mangadex',
});

/** The minimal durable copy of a manga (SRC-03, ADR-015): no description, no link, no person. */
export const toMangaSnapshot = (view: MangaView): MangaSnapshot => {
  const { fr, en } = view.titles;
  return {
    mangadexId: view.id,
    defaultTitle: view.defaultTitle,
    titles: { ...(en === undefined ? {} : { en }), ...(fr === undefined ? {} : { fr }) },
    coverFile: view.coverFile,
    tags: view.tags.map((tag) => tag.id),
    chapterCount: view.chapterCount,
    status: view.status,
    demographic: view.demographic,
    year: view.year,
    mangadexRating: view.rating,
  };
};
