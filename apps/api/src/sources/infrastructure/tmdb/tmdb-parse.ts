// Reading of TMDB v3 answers (V-03, V-09): only the fields the port gives, unknown fields ignored.
// A body of the wrong shape reads as absent, as an unknown record would.
import type { OfferType, WatchProvider } from '@torii/shared';

import { TMDB_LOGO_BASE } from '../../application/ports/tmdb-source.js';
import type {
  TmdbCandidate,
  TmdbKind,
  TmdbProviders,
  TmdbTitle,
} from '../../application/ports/tmdb-source.js';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

const integer = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) ? value : null;

/** An image path of image.tmdb.org (`/abc.jpg`); anything else is dropped. */
const imagePath = (value: unknown): string | null => {
  const path = text(value);
  return path !== null && /^\/[\w.-]+$/.test(path) ? path : null;
};

/** `/tv/{id}` or `/movie/{id}`. */
export const parseTitle = (json: unknown): TmdbTitle | null => {
  if (!isObject(json) || integer(json.id) === null) return null;
  const seasons = Array.isArray(json.seasons) ? json.seasons : [];
  return {
    overviewFr: text(json.overview),
    backdropPath: imagePath(json.backdrop_path),
    seasons: seasons.flatMap((season) => {
      if (!isObject(season)) return [];
      const id = integer(season.id);
      const number = integer(season.season_number);
      return id === null || number === null ? [] : [{ id, number }];
    }),
  };
};

/** The overview of `/tv/{id}/season/{n}` in one language; null when empty. */
export const parseSeasonOverview = (json: unknown): string | null =>
  isObject(json) ? text(json.overview) : null;

/** Offer types in the order they are listed: subscription first, purchase last. */
const OFFER_TYPES: readonly OfferType[] = ['flatrate', 'free', 'ads', 'rent', 'buy'];

/**
 * `results.{country}` of `…/watch/providers`: one entry per platform with all its offers, by
 * TMDB's `display_priority`, then by name. A country missing from `results` has no offer.
 */
export const parseProviders = (json: unknown, country: string): TmdbProviders | null => {
  if (!isObject(json) || !isObject(json.results)) return null;
  const block = json.results[country];
  if (!isObject(block)) return { link: null, providers: [] };
  const link = text(block.link);
  const byId = new Map<number, { provider: WatchProvider; priority: number }>();
  for (const offer of OFFER_TYPES) {
    const entries = Array.isArray(block[offer]) ? (block[offer] as unknown[]) : [];
    for (const entry of entries) {
      if (!isObject(entry)) continue;
      const id = integer(entry.provider_id);
      const name = text(entry.provider_name);
      if (id === null || name === null) continue;
      const priority = integer(entry.display_priority) ?? Number.MAX_SAFE_INTEGER;
      const known = byId.get(id);
      if (known === undefined) {
        const logo = imagePath(entry.logo_path);
        byId.set(id, {
          provider: {
            id,
            name,
            logoUrl: logo === null ? null : `${TMDB_LOGO_BASE}${logo}`,
            offers: [offer],
          },
          priority,
        });
      } else if (!known.provider.offers.includes(offer)) {
        byId.set(id, {
          provider: { ...known.provider, offers: [...known.provider.offers, offer] },
          priority: Math.min(known.priority, priority),
        });
      }
    }
  }
  const providers = [...byId.values()]
    .sort((a, b) => a.priority - b.priority || a.provider.name.localeCompare(b.provider.name))
    .map(({ provider }) => provider);
  return { link: link !== null && link.startsWith('https://') ? link : null, providers };
};

const yearOf = (date: unknown): number | null => {
  const value = text(date);
  return value !== null && /^\d{4}-/.test(value) ? Number(value.slice(0, 4)) : null;
};

/** `/search/tv` or `/search/movie`: page 1, as TMDB orders it. */
export const parseCandidates = (json: unknown, kind: TmdbKind): TmdbCandidate[] => {
  if (!isObject(json) || !Array.isArray(json.results)) return [];
  return json.results.flatMap((result): TmdbCandidate[] => {
    if (!isObject(result)) return [];
    const id = integer(result.id);
    if (id === null) return [];
    const names = (
      kind === 'tv' ? [result.name, result.original_name] : [result.title, result.original_title]
    ).flatMap((name): string[] => {
      const value = text(name);
      return value === null ? [] : [value];
    });
    return [
      {
        kind,
        id,
        names: [...new Set(names)],
        year: yearOf(kind === 'tv' ? result.first_air_date : result.release_date),
        originalLanguage: text(result.original_language),
      },
    ];
  });
};
