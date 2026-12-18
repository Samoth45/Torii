// Matches to correct by hand (D-41), logged with catalog and TMDB ids only, never personal data.
// Each line carries a stable code, `tmdb_dead_link` or `tmdb_movie_at_season_0`, to count them in
// the Vercel logs.
import { Logger } from '@nestjs/common';

import type { TmdbMatchReport } from '../../application/ports/anime-tmdb-links.js';

export const loggedTmdbMatchReport = (logger = new Logger('TmdbMatch')): TmdbMatchReport => ({
  deadLink(workId, link) {
    logger.warn(
      `tmdb_dead_link work=${workId} origin=${link.origin} tmdb=${link.kind}:${link.tmdbId}`,
    );
  },
  movieAtSeasonZero(workId, link, movieId) {
    logger.warn(
      `tmdb_movie_at_season_0 work=${workId} origin=${link.origin} tmdb=${link.kind}:${link.tmdbId}` +
        ` movie=${movieId ?? 'none'}`,
    );
  },
});
