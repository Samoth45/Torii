// GET /studios/:slug (specs 4.3, CAT-05, T-321): the anime of a studio. The slug is the studio name;
// `app.normalize` is applied again, so case and accents do not matter. The works follow the rules of
// the search (active only, erotica hidden by default), through its own SQL and GIN index.
import { sql } from 'drizzle-orm';
import type { Db } from '@torii/db';
import { SEARCH_PAGE_SIZE, err, ok } from '@torii/shared';
import type { Result, StudioQuery as StudioOptions, StudioResponse } from '@torii/shared';

import { companyDisplayName } from './company-names.js';
import { searchAnimeSql } from './search-works.query.js';
import { toWorkSummary } from './work-summary.js';
import type { WorkSummaryRow } from './work-summary.js';

type StudioRow = { readonly slug: string; readonly name: string };

export class StudioQuery {
  constructor(private readonly db: Db) {}

  /**
   * Unknown: no active work names the studio. A studio whose works are all erotic is known, with
   * an empty list by default.
   */
  async execute(
    slug: string,
    options: StudioOptions,
  ): Promise<Result<StudioResponse, 'STUDIO_NOT_FOUND'>> {
    // Names that differ by an accent share a slug: the most used one stands for the studio.
    const [studio] = await this.db.execute<StudioRow>(sql`
      select app.normalize(n.name) as slug, n.name
      from app.anime_dataset_entries e
      join app.works w on w.id = e.work_id
      cross join unnest(e.studios) n(name)
      where w.media_type = 'anime' and w.state = 'active'
        and app.normalize_array(e.studios) @> array[app.normalize(${slug})]
        and app.normalize(n.name) = app.normalize(${slug})
      group by n.name
      order by count(*) desc, n.name
      limit 1`);
    if (studio === undefined) return err('STUDIO_NOT_FOUND');
    const rows = await this.db.execute<WorkSummaryRow>(
      searchAnimeSql({
        type: 'anime',
        studio: studio.slug,
        genres: [],
        exclude: [],
        sort: options.sort,
        page: options.page,
        erotica: options.erotica,
      }),
    );
    return ok({
      studio: { slug: studio.slug, name: companyDisplayName(studio.name, studio.slug) },
      results: rows.slice(0, SEARCH_PAGE_SIZE).map(toWorkSummary),
      page: options.page,
      hasMore: rows.length > SEARCH_PAGE_SIZE,
    });
  }
}
