// Port of the anime enrichment source (ADR-014, ADR-029, specs 6.3): the Jikan v4 contract, on the
// instance of `JIKAN_BASE_URL` (Tenrai API). It gives what the dataset lacks: English and French
// titles, English synopsis, typed relations, characters and staff (CAT-04, CAT-07, LANG-02,
// LANG-03). Never blocking: each part fails alone, and the page renders without it (SRC-04).
import type { Result } from '@torii/shared';
import type { AnimeCharacter, AnimeStaffMember, RelationType } from '@torii/shared';

export type AnimeEnrichmentError = 'SOURCE_UNAVAILABLE';

/** A related work as the source names it: MyAnimeList id and media type. */
export interface SourceRelation {
  readonly type: RelationType;
  readonly mediaType: 'anime' | 'manga';
  readonly malId: number;
  readonly name: string;
}

/** What `/anime/{id}/full` gives. */
export interface AnimeEnrichmentRecord {
  readonly titles: { readonly en?: string; readonly fr?: string };
  /** English, without the `[Written by MAL Rewrite]` mention. */
  readonly synopsis: string | null;
  readonly relations: readonly SourceRelation[];
}

/**
 * The three reads of one anime. A part is null when the source does not know the anime, and an
 * error when the source is down, paused, or without an outbound token (no servable cache).
 */
export interface AnimeEnrichmentParts {
  readonly anime: Result<AnimeEnrichmentRecord | null, AnimeEnrichmentError>;
  readonly characters: Result<readonly AnimeCharacter[] | null, AnimeEnrichmentError>;
  readonly staff: Result<readonly AnimeStaffMember[] | null, AnimeEnrichmentError>;
}

export interface AnimeEnrichmentSource {
  /** False with `SOURCE_JIKAN=disabled`: every part is null, and nothing is credited. */
  readonly enabled: boolean;
  /** One anime by its MyAnimeList id. Never throws. */
  enrichment(malId: number): Promise<AnimeEnrichmentParts>;
}

export const ANIME_ENRICHMENT_SOURCE = Symbol('ANIME_ENRICHMENT_SOURCE');
