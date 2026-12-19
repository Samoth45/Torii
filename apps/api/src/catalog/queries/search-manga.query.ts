// GET /catalog/search, manga block (DISC-01, DISC-02, specs 4.3, T-306): MangaDex through the
// sources module (proxy + cache). The anime-only filters (format, season, studio) do not apply
// here; demographic applies here only. A failing source empties this block alone (NFR-RES-01).
import { SEARCH_PAGE_SIZE, mangaWorkId } from '@torii/shared';
import type { CatalogSearchQuery, MangaSearchBlock, SearchSort } from '@torii/shared';

import type { MangaLookup, MangaOrder, MangaSearchQuery } from '../../sources/index.js';
import { toMangaSummary } from './manga-summary.js';
import { isMangaExcludeOnly } from './mangadex-tag-labels.js';
import type { MangaWorks } from './manga-works.sql.js';

/** MangaDex never goes past its first 10 000 works (V-07 § 3.4). */
const MANGADEX_WINDOW = 10_000;

const EMPTY: MangaSearchBlock = { results: [], hasMore: false };

const ORDER: Readonly<Record<SearchSort, MangaOrder>> = {
  relevance: 'relevance',
  score: 'rating',
  year: 'year',
  title: 'title',
};

/** Anime statuses mapped to MangaDex; `upcoming` and `unknown` have no equivalent. */
const STATUSES: Readonly<
  Record<NonNullable<CatalogSearchQuery['status']>, MangaSearchQuery['statuses'] | null>
> = {
  finished: ['completed'],
  ongoing: ['ongoing'],
  upcoming: null,
  unknown: null,
};

/**
 * The MangaDex query of a search, or null when no manga can match: a status without equivalent,
 * or a `genres` tag MangaDex does not have. An unknown `exclude` tag excludes nothing. Group keys
 * of the dataset follow the MangaDex names (T-313): they match by name like a MangaDex tag.
 */
export const mangaQueryOf = (
  query: CatalogSearchQuery,
  tagIds: ReadonlyMap<string, string>,
): MangaSearchQuery | null => {
  const statuses = query.status === undefined ? undefined : STATUSES[query.status];
  if (statuses === null) return null;
  // An exclude-only tag in `genres` (an URL edited by hand) is ignored, never filtered on (T-313).
  const includedTags = query.genres
    .filter((tag) => !isMangaExcludeOnly(tag))
    .map((tag) => tagIds.get(tag));
  if (includedTags.some((id) => id === undefined)) return null;
  const excludedTags = query.exclude.flatMap((tag) => {
    const id = tagIds.get(tag);
    return id === undefined ? [] : [id];
  });
  return {
    ...(query.q === undefined ? {} : { title: query.q }),
    ...(query.year === undefined ? {} : { year: query.year }),
    ...(statuses === undefined ? {} : { statuses }),
    ...(query.demographic === undefined ? {} : { demographic: query.demographic }),
    includedTags: includedTags.filter((id) => id !== undefined),
    excludedTags,
    order: ORDER[query.sort],
    limit: SEARCH_PAGE_SIZE,
    offset: (query.page - 1) * SEARCH_PAGE_SIZE,
  };
};

export class SearchMangaQuery {
  constructor(
    private readonly lookup: MangaLookup,
    private readonly works: MangaWorks,
    private readonly now: () => number = Date.now,
  ) {}

  async execute(query: CatalogSearchQuery): Promise<MangaSearchBlock> {
    let tagIds: ReadonlyMap<string, string> = new Map();
    if (query.genres.length > 0 || query.exclude.length > 0) {
      const tags = await this.lookup.tagIdsByName();
      if ('error' in tags) return { ...EMPTY, error: tags.error };
      tagIds = tags.value;
    }
    const mangaQuery = mangaQueryOf(query, tagIds);
    if (mangaQuery === null) return EMPTY;
    const page = await this.lookup.search(mangaQuery, { allowErotica: query.erotica });
    if ('error' in page) return { ...EMPTY, error: page.error };
    const rows = await this.works.rowsOf(page.value.items.map((view) => mangaWorkId(view.id)));
    const now = this.now();
    const results = page.value.items.flatMap((view) => {
      const row = rows.get(mangaWorkId(view.id));
      // Excluded works never show (DISC-07).
      return row?.state === 'excluded' ? [] : [toMangaSummary(view, row, now)];
    });
    const end = mangaQuery.offset + SEARCH_PAGE_SIZE;
    return { results, hasMore: end < Math.min(page.value.total, MANGADEX_WINDOW) };
  }
}
