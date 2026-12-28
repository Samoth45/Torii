// Manga orders of MangaDex (specs 4.3, V-07, T-312): the ranking by Bayesian rating (DISC-05,
// GET /manga/rankings) and the most followed works (DISC-06, GET /popular?type=manga). Two source
// calls per page: the list, then the grouped statistics. The follow count is never given: the
// MangaDex order lags behind its own statistics (V-07 § 3.3).
import { MANGA_RANKING_WINDOW, SEARCH_PAGE_SIZE, mangaWorkId, ok } from '@torii/shared';
import type {
  MangaRankingQuery as MangaRankingOptions,
  MangaRankingResponse,
  RankedManga,
  Result,
} from '@torii/shared';

import type { MangaLookup } from '../../sources/index.js';
import { toMangaSummary } from './manga-summary.js';
import type { MangaWorks } from './manga-works.sql.js';

export class MangaRankingQuery {
  constructor(
    private readonly lookup: MangaLookup,
    private readonly works: MangaWorks,
    private readonly now: () => number = Date.now,
  ) {}

  async execute(
    { page, erotica }: MangaRankingOptions,
    order: 'rating' | 'followedCount' = 'rating',
  ): Promise<Result<MangaRankingResponse, 'SOURCE_UNAVAILABLE'>> {
    const offset = (page - 1) * SEARCH_PAGE_SIZE;
    const read = await this.lookup.search(
      { order, limit: SEARCH_PAGE_SIZE, offset },
      { allowErotica: erotica },
    );
    if ('error' in read) return read;
    const { items, total } = read.value;
    const rows = await this.works.rowsOf(items.map((view) => mangaWorkId(view.id)));
    const now = this.now();
    // The rank is the place in the MangaDex order: an excluded work (DISC-07) leaves its place empty.
    const results = items.flatMap((view, index): RankedManga[] => {
      const row = rows.get(mangaWorkId(view.id));
      if (row?.state === 'excluded') return [];
      return [
        {
          ...toMangaSummary(view, row, now),
          rank: offset + index + 1,
          ...(view.rating === null ? {} : { rating: view.rating }),
        },
      ];
    });
    return ok({
      source: 'mangadex',
      page,
      results,
      hasMore: offset + SEARCH_PAGE_SIZE < Math.min(total, MANGA_RANKING_WINDOW),
    });
  }
}
