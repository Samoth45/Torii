// GET /popular (DISC-06, specs 4.3, PO-02, T-312): the popular works of a media type, one page of
// 24. Anime: best dataset scores of the current and previous seasons (same rule as the ranking).
// Manga: most followed works of MangaDex. Each answer names its source (CA1).
import { sql } from 'drizzle-orm';
import type { Db } from '@torii/db';
import { previousSeason, seasonAt } from '@torii/domain';
import { SEARCH_PAGE_SIZE, ok } from '@torii/shared';
import type { PopularAnime, PopularQuery, PopularResponse, Result } from '@torii/shared';

import { isDiscoverable, isRankable, toRankedAnime } from './anime-ranking.sql.js';
import type { RankedAnimeRow } from './anime-ranking.sql.js';
import type { MangaRankingQuery } from './manga-ranking.query.js';
import { workSummaryColumns } from './work-summary.js';

export class PopularWorksQuery {
  constructor(
    private readonly db: Db,
    private readonly manga: MangaRankingQuery,
    private readonly now: () => number = Date.now,
  ) {}

  async execute({
    type,
    erotica,
  }: PopularQuery): Promise<Result<PopularResponse, 'SOURCE_UNAVAILABLE'>> {
    if (type === 'anime') return ok(await this.anime(erotica));
    const page = await this.manga.execute({ page: 1, erotica }, 'followedCount');
    if ('error' in page) return page;
    return ok({ type, source: page.value.source, results: page.value.results });
  }

  private async anime(erotica: boolean): Promise<PopularAnime> {
    const current = seasonAt(this.now());
    const seasons = [current, previousSeason(current)];
    const inSeasons = sql.join(
      seasons.map(({ year, season }) => sql`(${year}::int, ${season.toUpperCase()}::text)`),
      sql`, `,
    );
    const rows = await this.db.execute<RankedAnimeRow>(sql`
      select ${workSummaryColumns}, s.score::float8 as score
      from app.works w
      join app.anime_dataset_entries e on e.work_id = w.id
      join app.anime_dataset_scores s on s.work_id = w.id
      where ${isDiscoverable(erotica)} and (e.year, e.season) in (${inSeasons}) and ${isRankable}
      order by s.score desc, w.id
      limit ${SEARCH_PAGE_SIZE}`);
    return { type: 'anime', source: 'anime_dataset', seasons, results: toRankedAnime(rows, 0) };
  }
}
