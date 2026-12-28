// GET /anime/rankings (DISC-04, specs 4.3, T-312): anime by dataset score, filtered by format and
// year, 24 per page. Only the works of `isRankable`; equal scores are ordered by work id.
import { sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type { Db } from '@torii/db';
import { SEARCH_PAGE_SIZE } from '@torii/shared';
import type { AnimeRankingQuery as AnimeRankingOptions, AnimeRankingResponse } from '@torii/shared';

import { isDiscoverable, isRankable, toRankedAnime } from './anime-ranking.sql.js';
import type { RankedAnimeRow } from './anime-ranking.sql.js';
import { workSummaryColumns } from './work-summary.js';

export class AnimeRankingQuery {
  constructor(private readonly db: Db) {}

  async execute({
    format,
    year,
    page,
    erotica,
  }: AnimeRankingOptions): Promise<AnimeRankingResponse> {
    const filters: SQL[] = [isDiscoverable(erotica), isRankable];
    if (format !== undefined) filters.push(sql`e.type = ${format.toUpperCase()}`);
    if (year !== undefined) filters.push(sql`e.year = ${year}`);
    const offset = (page - 1) * SEARCH_PAGE_SIZE;
    const rows = await this.db.execute<RankedAnimeRow>(sql`
      select ${workSummaryColumns}, s.score::float8 as score
      from app.works w
      join app.anime_dataset_entries e on e.work_id = w.id
      join app.anime_dataset_scores s on s.work_id = w.id
      where ${sql.join(filters, sql` and `)}
      order by s.score desc, w.id
      limit ${SEARCH_PAGE_SIZE + 1} offset ${offset}`);
    return {
      source: 'anime_dataset',
      page,
      results: toRankedAnime(rows.slice(0, SEARCH_PAGE_SIZE), offset),
      hasMore: rows.length > SEARCH_PAGE_SIZE,
    };
  }
}
