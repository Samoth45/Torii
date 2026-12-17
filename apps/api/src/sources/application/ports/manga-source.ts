// Port of the manga source (ADR-027, specs 6.3). The adapter (MangaDex today) hides the source's
// shape: use cases only see accepted works. Content filtering is part of the contract (SRC-05,
// D-40): a pornographic work never comes out of a MangaSource, and an erotica one only when the
// caller allows it (PREF-02). "Absent" is a value (null, empty list), not an error: only
// SOURCE_UNAVAILABLE is an error (source down, paused, or no outbound token).
import type { ContentRating, MangaDemographic, Result } from '@torii/shared';

export type MangaSourceError = 'SOURCE_UNAVAILABLE';

/** PREF-02 of the user of the request: erotica works are served only when it is on. */
export interface MangaContentFilter {
  readonly allowErotica: boolean;
}

export interface MangaPerson {
  readonly id: string;
  readonly name: string;
}

export interface MangaTag {
  readonly id: string;
  /** English name, the only language MangaDex gives tags in. */
  readonly name: string;
  readonly group: string;
}

/** Official "where to read" link (DISPO-03): https only, never a mangadex.org domain. */
export interface OfficialLink {
  /** Key in MangaDex `links` (`engtl`, `raw`, `amz`, `ebj`, `cdj`, `bw`) or of `officialLinks`. */
  readonly key: string;
  readonly url: string;
}

export type MangaStatus = 'ongoing' | 'completed' | 'hiatus' | 'cancelled';

export interface MangaRecord {
  readonly id: string;
  /** Main title of the source, whatever its language. */
  readonly defaultTitle: string;
  /** First title per language: main title, then alternative titles. */
  readonly titles: Readonly<Record<string, string>>;
  readonly descriptions: Readonly<Record<string, string>>;
  readonly contentRating: ContentRating;
  readonly status: MangaStatus | null;
  readonly demographic: MangaDemographic | null;
  readonly year: number | null;
  readonly originalLanguage: string | null;
  /**
   * Chapter count of a completed work: its last chapter number when it is a positive integer.
   * Null for a work still running or an unusable value (CAT-02 CA2, LIST-03 CA2). Read from the
   * work's attributes only, never from the chapter endpoints.
   */
  readonly chapterCount: number | null;
  readonly tags: readonly MangaTag[];
  readonly authors: readonly MangaPerson[];
  readonly artists: readonly MangaPerson[];
  /** MyAnimeList id, a string of digits (IO-04). */
  readonly malId: string | null;
  readonly officialLinks: readonly OfficialLink[];
  /** MangaDex `fileName` of the cover (D-45): the API builds the signed relay URL from it. */
  readonly coverFile: string | null;
}

/**
 * Order of a list (specs 4.3, 6.3, V-07): title search, DISC-05 ranking, DISC-06 most followed,
 * year (descending) and title (ascending). Where null values go is the source's choice.
 */
export type MangaOrder = 'relevance' | 'rating' | 'followedCount' | 'year' | 'title';

export interface MangaSearchQuery {
  readonly title?: string;
  /** Works of one author or artist (CAT-05): their records then carry authors and artists. */
  readonly authorOrArtist?: string;
  readonly year?: number;
  /** Any of these statuses. */
  readonly statuses?: readonly MangaStatus[];
  readonly demographic?: MangaDemographic;
  /** Source tag ids, all required. */
  readonly includedTags?: readonly string[];
  /** Source tag ids, none allowed. */
  readonly excludedTags?: readonly string[];
  readonly order: MangaOrder;
  /** At most 100 (V-07). */
  readonly limit: number;
  /** `offset + limit` stays within the first 10 000 works (V-07): beyond, the page is empty. */
  readonly offset: number;
}

export interface MangaPage {
  readonly total: number;
  readonly items: readonly MangaRecord[];
}

export interface MangaSource {
  search(
    query: MangaSearchQuery,
    filter: MangaContentFilter,
  ): Promise<Result<MangaPage, MangaSourceError>>;
  /** Null: unknown, or rejected by the content filter (treated as not found, SRC-05 CA3). */
  findById(
    id: string,
    filter: MangaContentFilter,
  ): Promise<Result<MangaRecord | null, MangaSourceError>>;
  /** Grouped read (V-07, "abusive patterns"): unknown and rejected works are left out. */
  findByIds(
    ids: readonly string[],
    filter: MangaContentFilter,
  ): Promise<Result<readonly MangaRecord[], MangaSourceError>>;
  findAuthor(id: string): Promise<Result<MangaPerson | null, MangaSourceError>>;
  /**
   * MangaDex rating (E-49): `rating.bayesian`, rounded to 2 decimals, read in groups. Works
   * without a rating are absent from the map.
   */
  ratings(ids: readonly string[]): Promise<Result<ReadonlyMap<string, number>, MangaSourceError>>;
  /** Every tag of the source, to match the `genres` filter by name (T-306, until T-313). */
  tags(): Promise<Result<readonly MangaTag[], MangaSourceError>>;
}

export const MANGA_SOURCE = Symbol('MANGA_SOURCE');
