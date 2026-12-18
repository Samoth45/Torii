// Port of the anime → TMDB match table `anime_tmdb_links` (specs 2.4, D-41), as the API may use it
// (2.2): read every row; insert, confirm and delete `search` rows; on another row, change only the
// season conversion (`tmdb_season`, `tmdb_fetched_at`).
import type { TmdbKind } from './tmdb-source.js';

export type TmdbLinkOrigin = 'manual' | 'wikidata' | 'mapping' | 'search';

export interface TmdbLink {
  readonly kind: TmdbKind;
  readonly tmdbId: number;
  /** TMDB season number; null for a whole series or a movie, or before the conversion. */
  readonly season: number | null;
  /** TMDB season id (Wikidata), converted into `season` on first use. */
  readonly seasonId: number | null;
  readonly episodeOffset: number | null;
  readonly origin: TmdbLinkOrigin;
  /** Last information obtained from the TMDB API for this row (V-09); null if none. */
  readonly fetchedAt: Date | null;
}

export interface AnimeTmdbLinks {
  /** The row of the work; null without one. */
  findLink(workId: string): Promise<TmdbLink | null>;
  /**
   * Keeps a match found by the search (`search`, `verified = false`, `tmdb_fetched_at` now).
   * Does nothing when the work got a row meanwhile (import or another request).
   */
  saveSearchMatch(workId: string, kind: TmdbKind, tmdbId: number, at: Date): Promise<void>;
  /** Season conversion, or its reset (`season` and `at` null). Any origin. */
  setSeason(workId: string, season: number | null, at: Date | null): Promise<void>;
  /** Revalidation: the TMDB record still exists (`tmdb_fetched_at` = `at`). Any origin. */
  confirmFetched(workId: string, at: Date): Promise<void>;
  /** Revalidation: a `search` row whose TMDB record is gone. Never another origin. */
  deleteSearchMatch(workId: string): Promise<void>;
}

export const ANIME_TMDB_LINKS = Symbol('ANIME_TMDB_LINKS');

/**
 * Matches to correct by hand (a `manual` row, D-41), logged without personal data: catalog ids
 * and TMDB ids only.
 */
export interface TmdbMatchReport {
  /** The TMDB record of a row no longer exists (404). */
  deadLink(workId: string, link: TmdbLink): void;
  /** A film or a one-episode special attached to season 0 of a series (V-03 § 6.2). */
  movieAtSeasonZero(workId: string, link: TmdbLink, movieId: number | null): void;
}

export const TMDB_MATCH_REPORT = Symbol('TMDB_MATCH_REPORT');
