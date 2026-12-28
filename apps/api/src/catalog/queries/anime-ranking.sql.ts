// Which anime can be ranked by the dataset score (DISC-04, DISC-06, specs 4.3, T-312). The dataset
// gives no vote count: works not released yet, or known to one or two catalogs only, hold most of
// the 10.00 scores. Ranked works are therefore released ones, listed by at least 7 of the 10
// catalogs of the dataset (`external_ids`), a measure of how known they are.
// Aliases: `w` = app.works, `e` = app.anime_dataset_entries, `s` = app.anime_dataset_scores.
import { sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type { RankedAnime } from '@torii/shared';

import { toWorkSummary } from './work-summary.js';
import type { WorkSummaryRow } from './work-summary.js';

/** Catalogs (MyAnimeList, AniList, Kitsu…) a work must be listed by to be ranked. */
export const RANKED_MIN_SOURCES = 7;

/** True for a work whose score is reliable enough to order it. Null score: false or null. */
export const isRankable: SQL = sql`(
  s.score is not null and e.status in ('FINISHED', 'ONGOING') and (
    select count(distinct x.source) from app.external_ids x
    where x.work_id = w.id and x.origin = 'dataset'
  ) >= ${RANKED_MIN_SOURCES})`;

/** Works shown in the discovery views: active, erotica only on demand (DISC-07). */
export const isDiscoverable = (erotica: boolean): SQL =>
  erotica
    ? sql`w.media_type = 'anime' and w.state = 'active'`
    : sql`w.media_type = 'anime' and w.state = 'active' and w.content_rating <> 'erotica'`;

export type RankedAnimeRow = WorkSummaryRow & { readonly score: number };

/** `offset`: works before the first row. The rank is the place in the order, without ties. */
export const toRankedAnime = (rows: readonly RankedAnimeRow[], offset: number): RankedAnime[] =>
  rows.map((row, index) => ({
    ...toWorkSummary(row),
    rank: offset + index + 1,
    score: row.score,
  }));
