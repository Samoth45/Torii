// Catalog read models (specs 3.2, 4.3): work summaries, anime details and the search query.
import { z } from 'zod';

import { timestampSchema, workIdSchema } from './common.js';

/** Anime format, the dataset `type` in lower case (V-01). */
export const animeFormatSchema = z.enum(['tv', 'movie', 'ova', 'ona', 'special', 'unknown']);
export type AnimeFormat = z.infer<typeof animeFormatSchema>;

/** Anime airing status, the dataset `status` in lower case (V-01). */
export const animeStatusSchema = z.enum(['finished', 'ongoing', 'upcoming', 'unknown']);
export type AnimeStatus = z.infer<typeof animeStatusSchema>;

/** Anime season, the dataset `animeSeason.season` in lower case (`UNDEFINED` is omitted). */
export const seasonSchema = z.enum(['winter', 'spring', 'summer', 'fall']);
export type Season = z.infer<typeof seasonSchema>;

/** `works.content_rating` (2.4). Pornographic content is never a value (SRC-05). */
export const contentRatingSchema = z.enum(['safe', 'suggestive', 'erotica']);
export type ContentRating = z.infer<typeof contentRatingSchema>;

/** `works.state` (2.4). */
export const workStateSchema = z.enum(['active', 'retired', 'merged', 'excluded']);
export type WorkState = z.infer<typeof workStateSchema>;

/** Manga demographic (DISC-02, MangaDex `publicationDemographic`). */
export const mangaDemographicSchema = z.enum(['shounen', 'shoujo', 'seinen', 'josei']);
export type MangaDemographic = z.infer<typeof mangaDemographicSchema>;

/** Summary of a work (specs 3.2): search results, Dexie `works` cache, related works. */
export const workSummarySchema = z.object({
  id: workIdSchema,
  mediaType: z.string().min(1),
  defaultTitle: z.string(),
  titles: z.object({ fr: z.string().optional(), en: z.string().optional() }).optional(),
  /** Manga: relative URL of the signed relay route (D-45). Never the dataset placeholder. */
  imageUrl: z.string().optional(),
  /** Anime only (T-304). */
  format: animeFormatSchema.optional(),
  total: z.number().int().positive().optional(),
  durationSeconds: z.number().int().positive().optional(),
  year: z.number().int().optional(),
  season: seasonSchema.optional(),
  /** Manga: for guest recommendations (4.3). */
  mangadexId: z.uuid().optional(),
  tags: z.array(z.string()),
  contentRating: contentRatingSchema,
  state: workStateSchema,
  updatedAt: timestampSchema,
});
export type WorkSummary = z.infer<typeof workSummarySchema>;

/**
 * A related work of the dataset (`relatedAnime`), resolved through `external_ids` (T-304). The
 * dataset gives no relation type: `type` stays null until the Jikan enrichment (T-307, 2.4).
 */
export const animeRelationSchema = z.object({
  type: z.null(),
  work: workSummarySchema,
});
export type AnimeRelation = z.infer<typeof animeRelationSchema>;

/**
 * `GET /anime/:id` (specs 4.3): the dataset and our decisions, without enrichment. Missing values
 * are omitted, never null (CAT-01 CA1). `mergedInto` only for a merged work.
 */
export const animeDetailsSchema = workSummarySchema.extend({
  mediaType: z.literal('anime'),
  synonyms: z.array(z.string()),
  status: animeStatusSchema.optional(),
  studios: z.array(z.string()),
  producers: z.array(z.string()),
  /** Aggregated score of the dataset, 1 to 10. */
  score: z.number().optional(),
  mergedInto: workIdSchema.optional(),
  relations: z.array(animeRelationSchema),
});
export type AnimeDetails = z.infer<typeof animeDetailsSchema>;

/** Results per page of `GET /catalog/search` (4.3). */
export const SEARCH_PAGE_SIZE = 24;
/** Deepest page: past it the filters refine the search, a deep offset costs too much (4.3). */
export const SEARCH_MAX_PAGE = 100;
/** Tags per `genres` and per `exclude` (4.3, NFR-PERF-03). */
export const SEARCH_MAX_TAGS = 10;
export const SEARCH_QUERY_MAX_LENGTH = 200;

export const searchSortSchema = z.enum(['relevance', 'score', 'year', 'title']);
export type SearchSort = z.infer<typeof searchSortSchema>;

/** Lower case, trimmed, inner spaces collapsed: the form of the dataset tags. */
export const normalizeTag = (tag: string): string => tag.trim().replace(/\s+/g, ' ').toLowerCase();

const tagSchema = z.string().transform(normalizeTag).pipe(z.string().min(1).max(100));

/** A query parameter given once (`?genres=a`) or repeated (`?genres=a&genres=b`). */
const tagListSchema = z
  .union([z.string(), z.array(z.string())])
  .transform((value) => (Array.isArray(value) ? value : [value]))
  .pipe(z.array(tagSchema).max(SEARCH_MAX_TAGS))
  .transform((tags) => [...new Set(tags)]);

const boundedInt = (min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,4}$/)
    .transform(Number)
    .pipe(z.number().int().min(min).max(max));

/**
 * Query string of `GET /catalog/search` (4.3). `sort` defaults to `relevance` with `q` and to
 * `score` without; `relevance` without `q` is refused. `erotica=1` shows erotic works (DISC-07).
 */
export const catalogSearchQuerySchema = z
  .object({
    q: z
      .string()
      .trim()
      .max(SEARCH_QUERY_MAX_LENGTH)
      .transform((q) => (q === '' ? undefined : q))
      .optional(),
    type: z.enum(['anime', 'manga', 'all']).default('all'),
    format: animeFormatSchema.optional(),
    status: animeStatusSchema.optional(),
    year: boundedInt(1900, 2100).optional(),
    season: seasonSchema.optional(),
    genres: tagListSchema.default([]),
    exclude: tagListSchema.default([]),
    demographic: mangaDemographicSchema.optional(),
    studio: z.string().trim().min(1).max(200).optional(),
    sort: searchSortSchema.optional(),
    page: boundedInt(1, SEARCH_MAX_PAGE).default(1),
    erotica: z.enum(['0', '1']).optional(),
  })
  .superRefine((query, context) => {
    if (query.sort === 'relevance' && query.q === undefined)
      context.addIssue({ code: 'custom', path: ['sort'], message: 'VALIDATION_FAILED' });
  })
  .transform(({ erotica, sort, ...query }) => ({
    ...query,
    sort: sort ?? (query.q === undefined ? 'score' : 'relevance'),
    erotica: erotica === '1',
  }));
export type CatalogSearchQuery = z.infer<typeof catalogSearchQuerySchema>;

/** Query string of `GET /anime/:id` (4.3): `erotica=1` lists erotic related works (DISC-07). */
export const animeDetailsQuerySchema = z
  .object({ erotica: z.enum(['0', '1']).optional() })
  .transform(({ erotica }) => ({ erotica: erotica === '1' }));
export type AnimeDetailsQuery = z.infer<typeof animeDetailsQuerySchema>;

/** Response of `GET /catalog/search` (4.3). */
export const catalogSearchResponseSchema = z.object({
  results: z.array(workSummarySchema),
  page: z.number().int().min(1),
  hasMore: z.boolean(),
});
export type CatalogSearchResponse = z.infer<typeof catalogSearchResponseSchema>;
