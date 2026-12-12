// GET /catalog/search, anime part (DISC-01, DISC-02, ADR-013, specs 4.3): direct SQL read model.
// Titles: trigram similarity, word similarity and full text on `anime_title_search`, all served
// by its GIN indexes (V-01 § 8.6). Filters on indexed columns of `anime_dataset_entries`.
import { sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type { Db } from '@torii/db';
import { SEARCH_PAGE_SIZE } from '@torii/shared';
import type { CatalogSearchQuery, CatalogSearchResponse } from '@torii/shared';

import { toWorkSummary, workSummaryColumns } from './work-summary.js';
import type { WorkSummaryRow } from './work-summary.js';

const textArray = (values: readonly string[]): SQL =>
  sql`array[${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )}]::text[]`;

/** Anime filters of DISC-02, all combined (CA1). Only active works; erotica hidden by default. */
const animeFilters = (query: CatalogSearchQuery): SQL => {
  const filters: SQL[] = [sql`w.media_type = 'anime'`, sql`w.state = 'active'`];
  if (!query.erotica) filters.push(sql`w.content_rating <> 'erotica'`);
  if (query.format !== undefined) filters.push(sql`e.type = ${query.format.toUpperCase()}`);
  if (query.status !== undefined) filters.push(sql`e.status = ${query.status.toUpperCase()}`);
  if (query.year !== undefined) filters.push(sql`e.year = ${query.year}`);
  if (query.season !== undefined) filters.push(sql`e.season = ${query.season.toUpperCase()}`);
  // The dataset tags are lower case: the normalised tags of the query hit the GIN index as is.
  if (query.genres.length > 0) filters.push(sql`e.tags @> ${textArray(query.genres)}`);
  if (query.exclude.length > 0) filters.push(sql`not (e.tags && ${textArray(query.exclude)})`);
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
 * Works whose title or a synonym matches `q`, with their best rank: similarity of the whole title
 * (V-01 § 8.6: it ranks the expected work first), plus 1 for an exact title.
 */
const titleMatches = (q: string): SQL => sql`
  select t.work_id,
    max(similarity(t.title_norm, n.q) + case when t.title_norm = n.q then 1 else 0 end) as rank
  from (select app.normalize(${q}) as q) n
  join app.anime_title_search t
    on t.title_norm % n.q
    or n.q <% t.title_norm
    or to_tsvector('simple', t.title_norm) @@ plainto_tsquery('simple', n.q)
  group by t.work_id`;

/** The SQL of one page, also used by the EXPLAIN check of NFR-PERF-03. */
export const searchAnimeSql = (query: CatalogSearchQuery): SQL => {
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
    where ${animeFilters(query)}
    order by ${ORDER[query.sort]}
    limit ${SEARCH_PAGE_SIZE + 1} offset ${offset}`;
};

/** Filters that no anime can satisfy: the anime part is then empty (DISC-02 CA1). */
const excludesAnime = (query: CatalogSearchQuery): boolean =>
  query.type === 'manga' || query.demographic !== undefined;

export class SearchWorksQuery {
  constructor(private readonly db: Db) {}

  /** Manga results join with T-306; until then `type=all` gives the anime results. */
  async execute(query: CatalogSearchQuery): Promise<CatalogSearchResponse> {
    if (excludesAnime(query)) return { results: [], page: query.page, hasMore: false };
    const rows = await this.db.execute<WorkSummaryRow>(searchAnimeSql(query));
    return {
      results: rows.slice(0, SEARCH_PAGE_SIZE).map(toWorkSummary),
      page: query.page,
      hasMore: rows.length > SEARCH_PAGE_SIZE,
    };
  }
}
