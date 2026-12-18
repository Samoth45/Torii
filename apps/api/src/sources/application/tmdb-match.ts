// Automatic acceptance of a TMDB search result for an anime (V-03 § 7.3, ADR-017 amended, D-41).
// Same rule as the one V-03 measured (`v03_tmdb.py`, `auto_accept`): it accepted no wrong record
// on its samples. Pure functions: the use case calls the source.
import type { TmdbCandidate, TmdbKind } from './ports/tmdb-source.js';

/** What the dataset says of the anime, as the rule reads it. */
export interface MatchedWork {
  readonly title: string;
  readonly synonyms: readonly string[];
  readonly year: number | null;
  /** Dataset type: `TV`, `MOVIE`, `OVA`, `ONA`, `SPECIAL`, `UNKNOWN`; null when unknown. */
  readonly type: string | null;
  readonly episodes: number | null;
}

/**
 * V-03's normalization: accents and non-Latin letters dropped (NFKD then ASCII), lower case,
 * letters and digits only. A name that is left empty (a Japanese title) matches nothing.
 */
export const normalizeTitle = (title: string): string =>
  title
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/**
 * A candidate is accepted when one of its names equals the title or a synonym once normalized,
 * its year is within one year of the work's, and its original language is Japanese.
 */
export const acceptsCandidate = (work: MatchedWork, candidate: TmdbCandidate): boolean => {
  if (work.year === null || candidate.year === null) return false;
  if (Math.abs(candidate.year - work.year) > 1) return false;
  if (candidate.originalLanguage !== 'ja') return false;
  const names = new Set(
    [work.title, ...work.synonyms].map(normalizeTitle).filter((name) => name !== ''),
  );
  return candidate.names.some((name) => names.has(normalizeTitle(name)));
};

/**
 * Endpoints to search, in order: the dataset type picks the first one, the other is asked only
 * when the first gives no accepted record (V-03 § 7.3). A `TV` work is never searched as a movie
 * (D-41): V-03 saw a same-name movie accepted for a series.
 */
export const searchKinds = (work: MatchedWork): readonly TmdbKind[] => {
  if (work.type === 'TV') return ['tv'];
  return work.type === 'MOVIE' ? ['movie', 'tv'] : ['tv', 'movie'];
};

/** A one-off work: a film, or a special of a single episode (V-03 § 6.2, § 14.4 C5). */
export const isOneOff = (work: MatchedWork): boolean =>
  work.type === 'MOVIE' || (work.type === 'SPECIAL' && work.episodes === 1);
