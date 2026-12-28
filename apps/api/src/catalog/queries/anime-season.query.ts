// GET /anime/seasons/:year/:season (DISC-03, specs 4.3, T-312): every work of a season, upcoming
// ones included. Works with a reliable score first, best first, then the others by title.
import { sql } from 'drizzle-orm';
import type { Db } from '@torii/db';
import type { AnimeSeason } from '@torii/domain';
import type { AnimeSeasonQuery as AnimeSeasonOptions, WorkSummary } from '@torii/shared';

import { isDiscoverable, isRankable } from './anime-ranking.sql.js';
import { toWorkSummary, workSummaryColumns } from './work-summary.js';
import type { WorkSummaryRow } from './work-summary.js';

export class AnimeSeasonQuery {
  constructor(private readonly db: Db) {}

  async execute(
    { year, season }: AnimeSeason,
    { erotica }: AnimeSeasonOptions,
  ): Promise<WorkSummary[]> {
    const rows = await this.db.execute<WorkSummaryRow>(sql`
      select ${workSummaryColumns}
      from app.works w
      join app.anime_dataset_entries e on e.work_id = w.id
      left join app.anime_dataset_scores s on s.work_id = w.id
      where ${isDiscoverable(erotica)}
        and e.year = ${year} and e.season = ${season.toUpperCase()}
      order by case when ${isRankable} then s.score end desc nulls last,
        app.normalize(e.default_title), w.id`);
    return rows.map(toWorkSummary);
  }
}
