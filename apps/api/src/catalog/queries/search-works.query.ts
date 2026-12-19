// GET /catalog/search (DISC-01, DISC-02, ADR-013, specs 4.3): one block per media type, each with
// its own order and pages (T-306). Anime block: direct SQL read model below. Manga block:
// SearchMangaQuery (MangaDex). Filters of one type apply to its block only.
// Titles: trigram similarity, word similarity and full text on `anime_title_search`, all served
// by its GIN indexes (V-01 § 8.6). Filters on indexed columns of `anime_dataset_entries`.
import { sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type { Db } from '@torii/db';
import { SEARCH_PAGE_SIZE } from '@torii/shared';
import type { CatalogSearchQuery, CatalogSearchResponse, SearchBlock } from '@torii/shared';

import type { SearchMangaQuery } from './search-manga.query.js';
import { expansionOf, readTagExpansions } from './tag-groups.sql.js';
import type { TagExpansions } from './tag-groups.sql.js';

import { toWorkSummary, workSummaryColumns } from './work-summary.js';
import type { WorkSummaryRow } from './work-summary.js';

const textArray = (values: readonly string[]): SQL =>
  sql`array[${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )}]::text[]`;

const NO_GROUPS: TagExpansions = new Map();

/**
 * Anime filters of DISC-02, all combined (CA1). Only active works; erotica hidden by default.
 * `demographic` is a manga filter: it does not apply to this block (T-306).
 * Tag keys are groups (T-313): OR inside a group, AND between groups for `genres`; `exclude` drops
 * a work carrying any tag of its groups. An exclude-only group in `genres` is ignored.
 */
const animeFilters = (query: CatalogSearchQuery, groups: TagExpansions): SQL => {
  const filters: SQL[] = [sql`w.media_type = 'anime'`, sql`w.state = 'active'`];
  if (!query.erotica) filters.push(sql`w.content_rating <> 'erotica'`);
  if (query.format !== undefined) filters.push(sql`e.type = ${query.format.toUpperCase()}`);
  if (query.status !== undefined) filters.push(sql`e.status = ${query.status.toUpperCase()}`);
  if (query.year !== undefined) filters.push(sql`e.year = ${query.year}`);
  if (query.season !== undefined) filters.push(sql`e.season = ${query.season.toUpperCase()}`);
  // The dataset tags are lower case: the normalised tags of the query hit the GIN index as is.
  for (const key of query.genres) {
    const group = expansionOf(groups, key);
    if (!group.excludeOnly) filters.push(sql`e.tags && ${textArray(group.tags)}`);
  }
  const excluded = query.exclude.flatMap((key) => expansionOf(groups, key).tags);
  if (excluded.length > 0) filters.push(sql`not (e.tags && ${textArray(excluded)})`);
  if (query.studio !== undefined)
    filters.push(sql`app.normalize_array(e.studios) @> array[app.normalize(${query.studio})]`);
  return sql.join(filters, sql` and `);
};

/** Total order: equal values are ordered by work id, so pages never overlap nor skip a work. */
const ORDER: Record<CatalogSearchQuery['sort'], SQL> = {
  relevance: sql`m.rank desc, w.id`,
  score: sql`s.score desc nulls last, w.id`,
  year: sql`e.year desc nulls last, w.id`,
  title: sql`app.normalize(e.default_title), w.id`,
};

/**
 * Below 3 characters (spaces and accents left out) a query has no trigram of its own: trigrams
 * match tens of thousands of titles and rank them badly, full text finds the word (V-01 § 8.6).
 */
export const SHORT_QUERY_LENGTH = 3;

const isShort = (q: string): boolean =>
  q.normalize('NFKD').replace(/\p{M}|\s/gu, '').length < SHORT_QUERY_LENGTH;

/**
 * Works whose title or a synonym matches `q`, with their best rank: similarity of the whole title
 * (V-01 § 8.6: it ranks the expected work first), plus 1 for an exact title.
 * One branch per condition, joined by `union all`: with an `or`, Postgres rechecks every
 * candidate of every index against the three conditions, and the word similarity of tens of
 * thousands of rows took 90 % of the time (T-304 correction, CI runner).
 */
const titleMatches = (q: string): SQL => {
  const normalized = sql`app.normalize(${q})`;
  const fullText = sql`
    select work_id, title_norm from app.anime_title_search
    where to_tsvector('simple', title_norm) @@ plainto_tsquery('simple', ${normalized})`;
  const candidates = isShort(q)
    ? fullText
    : sql`
      select work_id, title_norm from app.anime_title_search where title_norm % ${normalized}
      union all
      select work_id, title_norm from app.anime_title_search where ${normalized} <% title_norm
      union all ${fullText}`;
  return sql`
    select c.work_id,
      max(similarity(c.title_norm, n.q) + case when c.title_norm = n.q then 1 else 0 end) as rank
    from (${candidates}) c, (select app.normalize(${q}) as q) n
    group by c.work_id`;
};

/** The SQL of one page, also used by the EXPLAIN check of NFR-PERF-03. */
export const searchAnimeSql = (
  query: CatalogSearchQuery,
  groups: TagExpansions = NO_GROUPS,
): SQL => {
  const offset = (query.page - 1) * SEARCH_PAGE_SIZE;
  const from =
    query.q === undefined
      ? sql`app.works w`
      : sql`(${titleMatches(query.q)}) m join app.works w on w.id = m.work_id`;
  return sql`
    select ${workSummaryColumns}
    from ${from}
    join app.anime_dataset_entries e on e.work_id = w.id
    left join app.anime_dataset_scores s on s.work_id = w.id
    where ${animeFilters(query, groups)}
    order by ${ORDER[query.sort]}
    limit ${SEARCH_PAGE_SIZE + 1} offset ${offset}`;
};

/** Similarity threshold of `%` in a title search (pg_trgm default 0.3). */
export const TITLE_SIMILARITY_THRESHOLD = 0.5;

/**
 * Settings of a title search, local to its transaction (T-304 correction, measured on the CI
 * runner). At the default 0.3, `%` gives tens of thousands of candidates for a title of common
 * words, each rechecked; at 0.5 a one-letter typo still matches (`cowboy bebob`: 0.79) and `<%`
 * covers typos inside a longer title. pg_trgm operators are estimated with a fixed selectivity:
 * the planner then prefers reading the 260 000 titles to the GIN indexes, ten times slower.
 */
export const titleSearchSettings = sql`
  select set_config('pg_trgm.similarity_threshold', ${String(TITLE_SIMILARITY_THRESHOLD)}, true),
    set_config('enable_seqscan', 'off', true)`;

export class SearchWorksQuery {
  constructor(
    private readonly db: Db,
    private readonly manga: SearchMangaQuery,
  ) {}

  /** A block is null when its type is not asked for; both blocks are read at once. */
  async execute(query: CatalogSearchQuery): Promise<CatalogSearchResponse> {
    const [anime, manga] = await Promise.all([
      query.type === 'manga' ? null : this.anime(query),
      query.type === 'anime' ? null : this.manga.execute(query),
    ]);
    return { page: query.page, anime, manga };
  }

  private async anime(query: CatalogSearchQuery): Promise<SearchBlock> {
    const groups = await readTagExpansions(this.db, [...query.genres, ...query.exclude]);
    const page = searchAnimeSql(query, groups);
    const rows =
      query.q === undefined
        ? await this.db.execute<WorkSummaryRow>(page)
        : await this.db.transaction(async (tx) => {
            await tx.execute(titleSearchSettings);
            return tx.execute<WorkSummaryRow>(page);
          });
    return {
      results: rows.slice(0, SEARCH_PAGE_SIZE).map(toWorkSummary),
      hasMore: rows.length > SEARCH_PAGE_SIZE,
    };
  }
}
