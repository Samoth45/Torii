// Catalog read models (specs 3.2, 4.3): work summaries, anime and manga details, the search
// query and its response, the author page.
import { z } from 'zod';

import { ISO_COUNTRY_CODES } from '../countries.js';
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
 * A studio (CAT-05, T-321). `slug`: the dataset name through `app.normalize`, encoded with
 * `encodeURIComponent` in URLs. `name`: the displayed spelling (4.3).
 */
export const studioSchema = z.object({ slug: z.string().min(1), name: z.string().min(1) });
export type Studio = z.infer<typeof studioSchema>;

/**
 * `GET /anime/:id` (specs 4.3): the dataset and our decisions, without enrichment. Missing values
 * are omitted, never null (CAT-01 CA1). `mergedInto` only for a merged work.
 */
export const animeDetailsSchema = workSummarySchema.extend({
  mediaType: z.literal('anime'),
  synonyms: z.array(z.string()),
  status: animeStatusSchema.optional(),
  studios: z.array(studioSchema),
  /** Displayed names (4.3). */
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

/** `:slug` of `GET /studios/:slug` (4.3), once decoded. */
export const studioSlugSchema = z.string().trim().min(1).max(200);

export const studioSortSchema = z.enum(['year', 'score']);
export type StudioSort = z.infer<typeof studioSortSchema>;

/** Query string of `GET /studios/:slug` (4.3, CAT-05). */
export const studioQuerySchema = z
  .object({
    sort: studioSortSchema.default('year'),
    page: boundedInt(1, SEARCH_MAX_PAGE).default(1),
    erotica: z.enum(['0', '1']).optional(),
  })
  .transform(({ erotica, ...query }) => ({ ...query, erotica: erotica === '1' }));
export type StudioQuery = z.infer<typeof studioQuerySchema>;

/** Response of `GET /studios/:slug` (4.3, CAT-05). */
export const studioResponseSchema = z.object({
  studio: studioSchema,
  results: z.array(workSummarySchema),
  page: z.number().int().min(1),
  hasMore: z.boolean(),
});
export type StudioResponse = z.infer<typeof studioResponseSchema>;

/** Query string of `GET /anime/:id` (4.3): `erotica=1` lists erotic related works (DISC-07). */
export const animeDetailsQuerySchema = z
  .object({ erotica: z.enum(['0', '1']).optional() })
  .transform(({ erotica }) => ({ erotica: erotica === '1' }));
export type AnimeDetailsQuery = z.infer<typeof animeDetailsQuerySchema>;

// --- Anime enrichment (T-307) ---

/** Interface language (LANG-01): the localized title and the synopsis are chosen for it. */
export const interfaceLocaleSchema = z.enum(['fr', 'en']);
export type InterfaceLocale = z.infer<typeof interfaceLocaleSchema>;

/**
 * Country of "Où regarder" (DISPO-01, PREF-01): ISO 3166-1 alpha-2, lower case accepted and upper
 * cased. A code outside the ISO list fails with VALIDATION_FAILED, never a silent null. The server
 * never guesses it (no IP geolocation, DISPO-02): the front sends the preference, or the country
 * deduced from the browser language.
 */
export const availabilityCountrySchema = z
  .string()
  .transform((code) => code.toUpperCase())
  .refine((code) => ISO_COUNTRY_CODES.has(code), { message: 'VALIDATION_FAILED' });

/**
 * Query string of `GET /anime/:id/enrichment` (4.3). `erotica=1` lists erotic related works, as
 * on `GET /anime/:id` (DISC-07). Without `country`, the availability block is `country_required`.
 */
export const animeEnrichmentQuerySchema = z
  .object({
    locale: interfaceLocaleSchema,
    erotica: z.enum(['0', '1']).optional(),
    country: availabilityCountrySchema.optional(),
  })
  .transform(({ locale, erotica, country }) => ({
    locale,
    erotica: erotica === '1',
    country: country ?? null,
  }));
export type AnimeEnrichmentQuery = z.infer<typeof animeEnrichmentQuerySchema>;

/** Relation types of the Jikan v4 contract (CAT-04); a type the contract adds reads `other`. */
export const relationTypeSchema = z.enum([
  'sequel',
  'prequel',
  'side_story',
  'spin_off',
  'adaptation',
  'alternative_version',
  'alternative_setting',
  'parent_story',
  'full_story',
  'summary',
  'character',
  'other',
]);
export type RelationType = z.infer<typeof relationTypeSchema>;

/**
 * A typed relation (CAT-04). Anime: `workId` is our work. Manga: `workId` and `mangadexId` only
 * when the MyAnimeList id is matched to a MangaDex work (`external_ids`). A work outside the
 * catalog has `workId: null`: shown without a link, never as a broken one (CA2).
 */
export const typedRelationSchema = z.object({
  type: relationTypeSchema,
  mediaType: z.enum(['anime', 'manga']),
  /** Title on MyAnimeList, for a work outside the catalog. */
  name: z.string(),
  workId: workIdSchema.nullable(),
  mangadexId: z.uuid().optional(),
});
export type TypedRelation = z.infer<typeof typedRelationSchema>;

export const animeCharacterSchema = z.object({
  name: z.string(),
  role: z.enum(['main', 'supporting']),
});
export type AnimeCharacter = z.infer<typeof animeCharacterSchema>;

export const animeStaffMemberSchema = z.object({
  name: z.string(),
  /** As MyAnimeList writes them (`Director`, `Script (eps 17, 21)`). */
  positions: z.array(z.string()),
});
export type AnimeStaffMember = z.infer<typeof animeStaffMemberSchema>;

/** Blocks a source provides, for the credit shown with them (CAT-08, LEG-04). */
export const enrichmentBlockSchema = z.enum([
  'titles',
  'synopsis',
  'bannerUrl',
  'typedRelations',
  'characters',
  'staff',
  'availability',
]);
export type EnrichmentBlock = z.infer<typeof enrichmentBlockSchema>;

/**
 * Credit of the source of some blocks (CAT-08, LEG-04). A code, never a text: the front writes it.
 * - `myanimelist` via `tenrai`: "MyAnimeList (via Tenrai)" (ADR-029, V-08 § 9.3);
 * - `tmdb`: synopsis and banner from TMDB (V-09 § 3.1);
 * - `justwatch` via `tmdb`: "Données de disponibilité : JustWatch", in text (DISPO-01 CA2, V-09 § 5.2).
 */
export const attributionSchema = z.discriminatedUnion('source', [
  z.object({
    source: z.literal('myanimelist'),
    via: z.literal('tenrai'),
    blocks: z.array(enrichmentBlockSchema),
  }),
  z.object({
    source: z.literal('tmdb'),
    blocks: z.array(z.enum(['synopsis', 'bannerUrl'])),
  }),
  z.object({
    source: z.literal('justwatch'),
    via: z.literal('tmdb'),
    blocks: z.array(z.literal('availability')),
  }),
]);
export type Attribution = z.infer<typeof attributionSchema>;

/** How an offer is made (TMDB watch providers): subscription, free, with ads, rent, buy. */
export const offerTypeSchema = z.enum(['flatrate', 'free', 'ads', 'rent', 'buy']);
export type OfferType = z.infer<typeof offerTypeSchema>;

/** A legal platform (DISPO-01), with every way it offers the work. Logo on image.tmdb.org. */
export const watchProviderSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  logoUrl: z.url({ protocol: /^https$/ }).nullable(),
  offers: z.array(offerTypeSchema).min(1),
});
export type WatchProvider = z.infer<typeof watchProviderSchema>;

/**
 * "Où regarder" for one country (DISPO-01). `providers` may be empty: no offer in that country.
 * `seriesFallback`: the work is a season whose own list is empty, these are the series' platforms,
 * shown with "disponibilités de la série" (CA4). `link`: TMDB page of the offers, for "Voir sur
 * TMDB" (V-09 § 3.3); null when TMDB gives none.
 */
export const availabilitySchema = z.object({
  country: z.string().regex(/^[A-Z]{2}$/),
  providers: z.array(watchProviderSchema),
  seriesFallback: z.boolean(),
  link: z.url({ protocol: /^https$/ }).nullable(),
});
export type Availability = z.infer<typeof availabilitySchema>;

/**
 * Why `availability` is or is not there: `listed` (block given), `country_required` (no `country`:
 * the front shows the country selector, DISPO-02), `unknown` (no TMDB match, "disponibilité
 * inconnue", DISPO-01 CA3), `source_unavailable` (TMDB down, paused or without token).
 */
export const availabilityStatusSchema = z.enum([
  'listed',
  'country_required',
  'unknown',
  'source_unavailable',
]);
export type AvailabilityStatus = z.infer<typeof availabilityStatusSchema>;

/**
 * `GET /anime/:id/enrichment` (4.3, ADR-014). Every block may be null: source disabled, down or
 * paused, or the work unknown to it (CAT-07 CA1, SRC-04). Then the default title is shown alone
 * (LANG-02 CA3). `synopsis.language` tells which language it is in (LANG-03). `bannerUrl`: TMDB
 * backdrop, loaded from image.tmdb.org, never copied (UI-09, V-09 § 3.2).
 */
export const animeEnrichmentSchema = z.object({
  titles: z.object({ en: z.string().optional(), fr: z.string().optional() }).nullable(),
  synopsis: z.object({ text: z.string(), language: interfaceLocaleSchema }).nullable(),
  bannerUrl: z.url({ protocol: /^https$/ }).nullable(),
  typedRelations: z.array(typedRelationSchema).nullable(),
  characters: z.array(animeCharacterSchema).nullable(),
  staff: z.array(animeStaffMemberSchema).nullable(),
  availability: availabilitySchema.nullable(),
  availabilityStatus: availabilityStatusSchema,
  attributions: z.array(attributionSchema),
});
export type AnimeEnrichment = z.infer<typeof animeEnrichmentSchema>;

/** One block of `GET /catalog/search` (4.3): 24 results at most, in the block's own order. */
export const searchBlockSchema = z.object({
  results: z.array(workSummarySchema),
  hasMore: z.boolean(),
});
export type SearchBlock = z.infer<typeof searchBlockSchema>;

/**
 * Manga block: MangaDex down with no servable cache leaves it empty with `SOURCE_UNAVAILABLE`,
 * the anime block is still answered (NFR-RES-01, T-306).
 */
export const mangaSearchBlockSchema = searchBlockSchema.extend({
  error: z.literal('SOURCE_UNAVAILABLE').optional(),
});
export type MangaSearchBlock = z.infer<typeof mangaSearchBlockSchema>;

/**
 * Response of `GET /catalog/search` (4.3, T-306): one block per media type, each with its own
 * order and pagination. A block is null when its type is not asked for (`type=anime|manga`).
 */
export const catalogSearchResponseSchema = z.object({
  page: z.number().int().min(1),
  anime: searchBlockSchema.nullable(),
  manga: mangaSearchBlockSchema.nullable(),
});
export type CatalogSearchResponse = z.infer<typeof catalogSearchResponseSchema>;

// --- Manga (T-306) ---

/** A MangaDex id (path parameter of the manga routes). */
export const mangadexIdSchema = z.uuid();

/** MangaDex publication status. */
export const mangaStatusSchema = z.enum(['ongoing', 'completed', 'hiatus', 'cancelled']);
export type MangaStatus = z.infer<typeof mangaStatusSchema>;

/** An author or artist of MangaDex: their page lists their works (CAT-05). */
export const mangaPersonSchema = z.object({ id: z.uuid(), name: z.string() });
export type MangaPerson = z.infer<typeof mangaPersonSchema>;

/**
 * Official "where to read" link (DISPO-03): https only, never mangadex.org. Entered by the
 * MangaDex community, so the domain is shown with each link (CA1).
 */
export const officialLinkSchema = z.object({
  /** Key of MangaDex `links` (`engtl`, `raw`, `amz`, `ebj`, `cdj`, `bw`) or of `officialLinks`. */
  key: z.string(),
  url: z.url({ protocol: /^https$/ }),
  domain: z.string(),
});
export type OfficialLink = z.infer<typeof officialLinkSchema>;

/**
 * `GET /manga/:mangadexId` (specs 4.3, CAT-02). `tags` are the English MangaDex tag names in the
 * form of `normalizeTag`, the form the `genres` filter takes. `total` is the chapter count of a
 * completed work only (CAT-02 CA2, LIST-03 CA2). No chapter list, no scanlation group, no reading
 * link other than the official ones. Missing values are omitted, never null.
 */
export const mangaDetailsSchema = workSummarySchema.extend({
  mediaType: z.literal('manga'),
  mangadexId: z.uuid(),
  /** Description per language code of MangaDex (`en`, `fr`, `ja-ro`…). */
  descriptions: z.record(z.string(), z.string()),
  status: mangaStatusSchema.optional(),
  demographic: mangaDemographicSchema.optional(),
  originalLanguage: z.string().optional(),
  /** Relative URL of the 512 px cover through the signed relay route (D-45). */
  largeImageUrl: z.string().optional(),
  authors: z.array(mangaPersonSchema),
  artists: z.array(mangaPersonSchema),
  /** MangaDex Bayesian rating, 2 decimals (DISC-05, E-49). */
  rating: z.number().optional(),
  officialLinks: z.array(officialLinkSchema),
  /** Credit kept with the data (LEG-04). */
  attribution: z.literal('mangadex'),
});
export type MangaDetails = z.infer<typeof mangaDetailsSchema>;

/** Query string of `GET /manga/:mangadexId` (4.3): `erotica=1` serves an erotic work (DISC-07). */
export const mangaDetailsQuerySchema = animeDetailsQuerySchema;
export type MangaDetailsQuery = z.infer<typeof mangaDetailsQuerySchema>;

export const authorSortSchema = z.enum(['year', 'rating']);
export type AuthorSort = z.infer<typeof authorSortSchema>;

/** Query string of `GET /manga/authors/:mangadexAuthorId` (4.3, CAT-05). */
export const mangaAuthorQuerySchema = z
  .object({
    sort: authorSortSchema.default('year'),
    page: boundedInt(1, SEARCH_MAX_PAGE).default(1),
    erotica: z.enum(['0', '1']).optional(),
  })
  .transform(({ erotica, ...query }) => ({ ...query, erotica: erotica === '1' }));
export type MangaAuthorQuery = z.infer<typeof mangaAuthorQuerySchema>;

export const mangaRoleSchema = z.enum(['author', 'artist']);
export type MangaRole = z.infer<typeof mangaRoleSchema>;

/** A work of an author's page, with the person's roles in it. */
export const mangaAuthorWorkSchema = workSummarySchema.extend({
  roles: z.array(mangaRoleSchema).min(1),
});
export type MangaAuthorWork = z.infer<typeof mangaAuthorWorkSchema>;

/** Response of `GET /manga/authors/:mangadexAuthorId` (4.3, CAT-05). */
export const mangaAuthorResponseSchema = z.object({
  author: mangaPersonSchema,
  results: z.array(mangaAuthorWorkSchema),
  page: z.number().int().min(1),
  hasMore: z.boolean(),
});
export type MangaAuthorResponse = z.infer<typeof mangaAuthorResponseSchema>;

// --- Seasons, rankings, popular (T-312) ---

/** Path of `GET /anime/seasons/:year/:season` (4.3, DISC-03). */
export const seasonYearSchema = boundedInt(1900, 2100);

const eroticaQuery = { erotica: z.enum(['0', '1']).optional() };

/** Query string of `GET /anime/seasons/:year/:season`: `erotica=1` shows erotic works (DISC-07). */
export const animeSeasonQuerySchema = animeDetailsQuerySchema;
export type AnimeSeasonQuery = z.infer<typeof animeSeasonQuerySchema>;

/** Response of `GET /anime/seasons/:year/:season`: the whole season, in the API order. */
export const animeSeasonResponseSchema = z.array(workSummarySchema);

/** Query string of `GET /anime/rankings` (4.3, DISC-04). */
export const animeRankingQuerySchema = z
  .object({
    format: animeFormatSchema.optional(),
    year: boundedInt(1900, 2100).optional(),
    page: boundedInt(1, SEARCH_MAX_PAGE).default(1),
    ...eroticaQuery,
  })
  .transform(({ erotica, ...query }) => ({ ...query, erotica: erotica === '1' }));
export type AnimeRankingQuery = z.infer<typeof animeRankingQuerySchema>;

/** MangaDex serves the first 10 000 works of a ranking (V-07 § 3.4). */
export const MANGA_RANKING_WINDOW = 10_000;
export const MANGA_RANKING_MAX_PAGE = Math.ceil(MANGA_RANKING_WINDOW / SEARCH_PAGE_SIZE);

/** Query string of `GET /manga/rankings` (4.3, DISC-05). */
export const mangaRankingQuerySchema = z
  .object({ page: boundedInt(1, MANGA_RANKING_MAX_PAGE).default(1), ...eroticaQuery })
  .transform(({ erotica, ...query }) => ({ ...query, erotica: erotica === '1' }));
export type MangaRankingQuery = z.infer<typeof mangaRankingQuerySchema>;

/** Where an order comes from (DISC-05 CA1, DISC-06 CA1): a code, the front writes the credit. */
export const rankingSourceSchema = z.enum(['anime_dataset', 'mangadex']);
export type RankingSource = z.infer<typeof rankingSourceSchema>;

export const rankedAnimeSchema = workSummarySchema.extend({
  rank: z.number().int().min(1),
  /** Aggregated score of the dataset, 1 to 10. */
  score: z.number(),
});
export type RankedAnime = z.infer<typeof rankedAnimeSchema>;

export const rankedMangaSchema = workSummarySchema.extend({
  rank: z.number().int().min(1),
  /** MangaDex Bayesian rating, 2 decimals (E-49); omitted when MangaDex gives none. */
  rating: z.number().optional(),
});
export type RankedManga = z.infer<typeof rankedMangaSchema>;

/** Response of `GET /anime/rankings` (DISC-04). */
export const animeRankingResponseSchema = z.object({
  source: z.literal('anime_dataset'),
  page: z.number().int().min(1),
  results: z.array(rankedAnimeSchema),
  hasMore: z.boolean(),
});
export type AnimeRankingResponse = z.infer<typeof animeRankingResponseSchema>;

/** Response of `GET /manga/rankings` (DISC-05). */
export const mangaRankingResponseSchema = z.object({
  source: z.literal('mangadex'),
  page: z.number().int().min(1),
  results: z.array(rankedMangaSchema),
  hasMore: z.boolean(),
});
export type MangaRankingResponse = z.infer<typeof mangaRankingResponseSchema>;

/** Query string of `GET /popular` (4.3, DISC-06). */
export const popularQuerySchema = z
  .object({ type: z.enum(['anime', 'manga']), ...eroticaQuery })
  .transform(({ type, erotica }) => ({ type, erotica: erotica === '1' }));
export type PopularQuery = z.infer<typeof popularQuerySchema>;

/** Current and previous seasons, by dataset score. */
export const popularAnimeSchema = z.object({
  type: z.literal('anime'),
  source: z.literal('anime_dataset'),
  /** The current season first. */
  seasons: z.array(z.object({ year: z.number().int(), season: seasonSchema })),
  results: z.array(rankedAnimeSchema),
});
export type PopularAnime = z.infer<typeof popularAnimeSchema>;

/** Most followed works of MangaDex, all time. The follow count is never given (V-07 § 3.3). */
export const popularMangaSchema = z.object({
  type: z.literal('manga'),
  source: z.literal('mangadex'),
  results: z.array(rankedMangaSchema),
});
export type PopularManga = z.infer<typeof popularMangaSchema>;

/** Response of `GET /popular?type=anime|manga` (4.3, DISC-06). */
export const popularResponseSchema = z.discriminatedUnion('type', [
  popularAnimeSchema,
  popularMangaSchema,
]);
export type PopularResponse = z.infer<typeof popularResponseSchema>;

/** Source of `GET /tags` (4.3, T-313): the dataset tags or the MangaDex tags. */
export const tagSourceSchema = z.enum(['anime_dataset', 'mangadex']);
export type TagSource = z.infer<typeof tagSourceSchema>;

export const tagCategorySchema = z.enum(['genre', 'demographic', 'format', 'theme', 'other']);
export type TagCategory = z.infer<typeof tagCategorySchema>;

/** Query string of `GET /tags` (4.3): `erotica=1` lists the erotic tags too (DISC-07). */
export const tagListQuerySchema = z
  .object({ source: tagSourceSchema, erotica: z.enum(['0', '1']).optional() })
  .transform(({ source, erotica }) => ({ source, erotica: erotica === '1' }));
export type TagListQuery = z.infer<typeof tagListQuerySchema>;

/**
 * One group of tags (2.4): its key is what `genres` and `exclude` take, its raw tags what the
 * works carry. Labels are null for a dataset tag outside the list (the front shows the raw tag).
 * `excludeOnly`: offered only in the « Exclure » menu, ignored in `genres` (T-313).
 */
export const tagGroupSchema = z.object({
  key: z.string().min(1),
  category: tagCategorySchema,
  labelFr: z.string().nullable(),
  labelEn: z.string().nullable(),
  tags: z.array(z.string().min(1)).min(1),
  excludeOnly: z.boolean(),
});
export type TagGroup = z.infer<typeof tagGroupSchema>;

/** Response of `GET /tags` (4.3): the groups in their display order. */
export const tagListResponseSchema = z.object({
  source: tagSourceSchema,
  groups: z.array(tagGroupSchema),
});
export type TagListResponse = z.infer<typeof tagListResponseSchema>;
