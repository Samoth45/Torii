// Port of the TMDB source (ADR-015, ADR-017, D-41, specs 4.4, 4.5, V-03, V-09): French synopsis,
// banner and legal platforms per country ("Où regarder", JustWatch data) of a TMDB series, season
// or movie, and the title search of the anime → TMDB match. Never blocking: what fails is left out
// and the page renders without it (SRC-04).
import type { Result, WatchProvider } from '@torii/shared';

export type TmdbError = 'SOURCE_UNAVAILABLE';

export type TmdbKind = 'tv' | 'movie';

/** A TMDB series or movie, read in French (`language=fr-FR`). */
export interface TmdbTitle {
  /** French overview; null when TMDB has none (it answers an empty string then). */
  readonly overviewFr: string | null;
  /** `backdrop_path`, the banner (UI-09); null when TMDB has none. */
  readonly backdropPath: string | null;
  /** Seasons of a series: TMDB season id and number (`tmdb_season_id` conversion). Movie: empty. */
  readonly seasons: readonly { readonly id: number; readonly number: number }[];
}

/** Overviews of one season, in both interface languages (LANG-03 CA1). */
export interface TmdbSeason {
  readonly overview: { readonly fr?: string; readonly en?: string };
}

/** Platforms of one series, season or movie in one country (`results.{country}`). */
export interface TmdbProviders {
  /** `results.{country}.link`, the TMDB page of the offers (V-09 § 3.3); null without it. */
  readonly link: string | null;
  /** Empty when the country has no offer. */
  readonly providers: readonly WatchProvider[];
}

/** One result of `/search/tv` or `/search/movie`, as the acceptance rule reads it (V-03 § 7.3). */
export interface TmdbCandidate {
  readonly kind: TmdbKind;
  readonly id: number;
  /** `name` and `original_name` (`title` and `original_title` for a movie). */
  readonly names: readonly string[];
  /** Year of `first_air_date` or `release_date`; null when TMDB has none. */
  readonly year: number | null;
  readonly originalLanguage: string | null;
}

export interface TmdbSource {
  /** False with `SOURCE_TMDB=disabled`: nothing is called, everything is absent (SRC-04). */
  readonly enabled: boolean;
  /** `/tv/{id}` or `/movie/{id}` in French; null when TMDB does not know it (404). */
  title(kind: TmdbKind, id: number): Promise<Result<TmdbTitle | null, TmdbError>>;
  /** `/tv/{id}/season/{n}` in French and English; null when the season does not exist (404). */
  season(tvId: number, number: number): Promise<Result<TmdbSeason | null, TmdbError>>;
  /**
   * `…/watch/providers` of a movie, a series (`season` null) or a season, for one country; null
   * when TMDB does not know the record (404).
   */
  providers(
    target: { readonly kind: TmdbKind; readonly id: number; readonly season: number | null },
    country: string,
  ): Promise<Result<TmdbProviders | null, TmdbError>>;
  /** `/search/tv` or `/search/movie` with the exact year when known (V-03 § 7). Never cached. */
  search(
    kind: TmdbKind,
    query: string,
    year: number | null,
  ): Promise<Result<readonly TmdbCandidate[], TmdbError>>;
}

export const TMDB_SOURCE = Symbol('TMDB_SOURCE');

/** Banner size on image.tmdb.org (V-09 § 3.2): loaded by the browser, never copied by us. */
export const TMDB_BANNER_BASE = 'https://image.tmdb.org/t/p/w1280';
/** Platform logo size on image.tmdb.org. */
export const TMDB_LOGO_BASE = 'https://image.tmdb.org/t/p/w92';
