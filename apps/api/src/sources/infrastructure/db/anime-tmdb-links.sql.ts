// Postgres adapter of the AnimeTmdbLinks port (specs 2.2, 2.4, D-41), role app_api. The policies
// and the trigger `guard_api_update` hold the limits: `search` rows only for insert and delete,
// season conversion only on the other rows (migrations 0005 and 0007).
import { sql } from 'drizzle-orm';
import type { Db } from '@torii/db';

import type {
  AnimeTmdbLinks,
  TmdbLink,
  TmdbLinkOrigin,
} from '../../application/ports/anime-tmdb-links.js';
import type { TmdbKind } from '../../application/ports/tmdb-source.js';

type LinkRow = {
  readonly tmdb_kind: TmdbKind;
  readonly tmdb_id: number;
  readonly tmdb_season: number | null;
  readonly tmdb_season_id: number | null;
  readonly episode_offset: number | null;
  readonly origin: TmdbLinkOrigin;
  readonly tmdb_fetched_at: Date | string | null;
};

export const sqlAnimeTmdbLinks = (db: Db): AnimeTmdbLinks => ({
  async findLink(workId) {
    const [row] = await db.execute<LinkRow>(sql`
      select tmdb_kind, tmdb_id, tmdb_season, tmdb_season_id, episode_offset, origin, tmdb_fetched_at
      from app.anime_tmdb_links where work_id = ${workId}`);
    if (row === undefined) return null;
    const link: TmdbLink = {
      kind: row.tmdb_kind,
      tmdbId: row.tmdb_id,
      season: row.tmdb_season,
      seasonId: row.tmdb_season_id,
      episodeOffset: row.episode_offset,
      origin: row.origin,
      fetchedAt: row.tmdb_fetched_at === null ? null : new Date(row.tmdb_fetched_at),
    };
    return link;
  },

  async saveSearchMatch(workId, kind, tmdbId, at) {
    await db.execute(sql`
      insert into app.anime_tmdb_links
        (work_id, tmdb_kind, tmdb_id, origin, verified, checked_at, tmdb_fetched_at)
      values (${workId}, ${kind}, ${tmdbId}, 'search', false, ${at.toISOString()}, ${at.toISOString()})
      on conflict (work_id) do nothing`);
  },

  async setSeason(workId, season, at) {
    await db.execute(sql`
      update app.anime_tmdb_links
      set tmdb_season = ${season}, tmdb_fetched_at = ${at === null ? null : at.toISOString()}
      where work_id = ${workId}`);
  },

  async confirmFetched(workId, at) {
    await db.execute(sql`
      update app.anime_tmdb_links set tmdb_fetched_at = ${at.toISOString()}
      where work_id = ${workId}`);
  },

  async deleteSearchMatch(workId) {
    await db.execute(sql`
      delete from app.anime_tmdb_links where work_id = ${workId} and origin = 'search'`);
  },
});
