// State of the Discover page (DISC-02, specs 7.1): it lives in the URL only, so a search can be
// shared and reloaded (CA2). Each parameter is read on its own: a value the API would refuse (an
// URL edited by hand) is dropped, never an error page. The URL is canonical: defaults left out,
// parameters in a fixed order, the filters of the other media type dropped (format, season and
// studio are anime filters, demographic a manga filter, 4.3).
import {
  SEARCH_MAX_TAGS,
  SEARCH_QUERY_MAX_LENGTH,
  animeFormatSchema,
  animeStatusSchema,
  mangaDemographicSchema,
  normalizeTag,
  searchSortSchema,
  seasonSchema,
} from '@torii/shared';
import type { AnimeFormat, AnimeStatus, MangaDemographic, SearchSort, Season } from '@torii/shared';
import { z } from 'zod';

import { navRoutes } from '../navigation/routes';

export const discoverTypes = ['all', 'anime', 'manga'] as const;
export type DiscoverType = (typeof discoverTypes)[number];

export type DiscoverState = {
  readonly q: string | undefined;
  readonly type: DiscoverType;
  /** Tag group keys (4.3, T-313). */
  readonly genres: readonly string[];
  readonly exclude: readonly string[];
  readonly status: AnimeStatus | undefined;
  readonly year: number | undefined;
  readonly format: AnimeFormat | undefined;
  readonly season: Season | undefined;
  readonly studio: string | undefined;
  readonly demographic: MangaDemographic | undefined;
  /** Undefined: the API default (relevance with a query, score without). */
  readonly sort: SearchSort | undefined;
};

export type SearchParams = Readonly<Record<string, string | readonly string[] | undefined>>;

const first = (value: string | readonly string[] | undefined): string | undefined =>
  typeof value === 'string' ? value : value?.[0];

const pick = <T>(schema: z.ZodType<T>, value: string | undefined): T | undefined => {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
};

const tags = (value: string | readonly string[] | undefined): string[] => {
  const values = value === undefined ? [] : typeof value === 'string' ? [value] : value;
  const keys = values.map(normalizeTag).filter((key) => key !== '' && key.length <= 100);
  return [...new Set(keys)].slice(0, SEARCH_MAX_TAGS);
};

const text = (value: string | undefined, max: number): string | undefined => {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === '' ? undefined : trimmed.slice(0, max);
};

const yearSchema = z
  .string()
  .regex(/^\d{4}$/)
  .transform(Number)
  .pipe(z.number().int().min(1900).max(2100));

/** Keeps only the filters of the media type (all: every filter applies to its own block). */
export const withType = (state: DiscoverState, type: DiscoverType): DiscoverState => ({
  ...state,
  type,
  format: type === 'manga' ? undefined : state.format,
  season: type === 'manga' ? undefined : state.season,
  studio: type === 'manga' ? undefined : state.studio,
  demographic: type === 'anime' ? undefined : state.demographic,
});

export const parseDiscoverParams = (params: SearchParams): DiscoverState => {
  const q = text(first(params['q']), SEARCH_QUERY_MAX_LENGTH);
  const sort = pick(searchSortSchema, first(params['sort']));
  const state: DiscoverState = {
    q,
    type: pick(z.enum(discoverTypes), first(params['type'])) ?? 'all',
    genres: tags(params['genres']),
    exclude: tags(params['exclude']),
    status: pick(animeStatusSchema, first(params['status'])),
    year: pick(yearSchema, first(params['year'])),
    format: pick(animeFormatSchema, first(params['format'])),
    season: pick(seasonSchema, first(params['season'])),
    studio: text(first(params['studio']), 200),
    demographic: pick(mangaDemographicSchema, first(params['demographic'])),
    // `relevance` without a query is refused by the API (4.3).
    sort: sort === 'relevance' && q === undefined ? undefined : sort,
  };
  return withType(state, state.type);
};

const queryOf = (state: DiscoverState, type: DiscoverType = state.type): URLSearchParams => {
  const query = new URLSearchParams();
  const set = (key: string, value: string | number | undefined) => {
    if (value !== undefined) query.set(key, String(value));
  };
  set('q', state.q);
  if (type !== 'all') query.set('type', type);
  for (const key of state.genres) query.append('genres', key);
  for (const key of state.exclude) query.append('exclude', key);
  set('status', state.status);
  set('format', state.format);
  set('year', state.year);
  set('season', state.season);
  set('studio', state.studio);
  set('demographic', state.demographic);
  set('sort', state.sort);
  return query;
};

const withQuery = (path: string, query: URLSearchParams): string => {
  const search = query.toString();
  return search === '' ? path : `${path}?${search}`;
};

/** The Discover URL of a state (`/discover?…`). */
export const discoverHref = (state: DiscoverState): string =>
  withQuery(navRoutes.discover, queryOf(state));

/** `GET /api/catalog/search` for one block and one page of the search (« Voir plus », 4.3). */
export const searchApiPath = (
  state: DiscoverState,
  options: { readonly type?: DiscoverType; readonly page?: number } = {},
): string => {
  const query = queryOf(state, options.type);
  if (options.page !== undefined && options.page > 1) query.set('page', String(options.page));
  return withQuery('/api/catalog/search', query);
};

export type ChipKind =
  'genres' | 'exclude' | 'status' | 'format' | 'year' | 'season' | 'studio' | 'demographic';

export type DiscoverChip = { readonly id: string; readonly kind: ChipKind; readonly value: string };

/** Active filters in the order of the bar; the query, the type and the sort are not chips. */
export const chipsOf = (state: DiscoverState): DiscoverChip[] => {
  const single = (kind: ChipKind, value: string | number | undefined): DiscoverChip[] =>
    value === undefined ? [] : [{ id: kind, kind, value: String(value) }];
  return [
    ...state.genres.map((value) => ({ id: `genres:${value}`, kind: 'genres' as const, value })),
    ...state.exclude.map((value) => ({ id: `exclude:${value}`, kind: 'exclude' as const, value })),
    ...single('status', state.status),
    ...single('format', state.format),
    ...single('year', state.year),
    ...single('season', state.season),
    ...single('studio', state.studio),
    ...single('demographic', state.demographic),
  ];
};

export const withoutChip = (state: DiscoverState, id: string): DiscoverState => {
  const [kind, value] = id.split(/:(.*)/s);
  if (kind === 'genres') return { ...state, genres: state.genres.filter((key) => key !== value) };
  if (kind === 'exclude')
    return { ...state, exclude: state.exclude.filter((key) => key !== value) };
  return kind === undefined || !(kind in state) ? state : { ...state, [kind]: undefined };
};

/** « Réinitialiser »: every filter off, the query, the type and the sort kept. */
export const resetFilters = (state: DiscoverState): DiscoverState => ({
  ...parseDiscoverParams({}),
  q: state.q,
  type: state.type,
  sort: state.sort,
});
