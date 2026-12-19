// Catalog tables (specs 2.4, T-301). Roles, RLS policies, grants and the `unlogged` work tables
// are in the hand-written migration `0005_catalog_security` (drizzle-kit does not generate them).
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

import { app } from './app.js';

const createdAt = () =>
  timestamp('created_at', { withTimezone: true })
    .notNull()
    .default(sql`now()`);

/**
 * Media types (CAT-09). The rules of a type (progression unit) live here, never hard-coded in
 * lists, stats or import/export. Reference data: `anime`, `manga`.
 */
export const mediaTypes = app.table(
  'media_types',
  {
    code: text('code').primaryKey(),
    unit: text('unit').notNull(),
    labelFr: text('label_fr').notNull(),
    labelEn: text('label_en').notNull(),
  },
  (table) => [
    check('media_types_unit_check', sql`${table.unit} in ('episode', 'chapter', 'volume')`),
  ],
);

/**
 * Generic identity of a work (CAT-09) and our decisions about it, kept apart from the dataset
 * (ODbL, ADR-016). Anime ids are random, manga ids are v5(mangadex_id) (D-09).
 */
export const works = app.table(
  'works',
  {
    id: uuid('id').primaryKey(),
    mediaType: text('media_type')
      .notNull()
      .references(() => mediaTypes.code),
    origin: text('origin').notNull(),
    state: text('state').notNull().default('active'),
    mergedInto: uuid('merged_into').references((): AnyPgColumn => works.id),
    contentRating: text('content_rating').notNull().default('safe'),
    contentRatingSource: text('content_rating_source'),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (table) => [
    index('works_media_type_state_idx').on(table.mediaType, table.state),
    check('works_origin_check', sql`${table.origin} in ('anime_dataset', 'mangadex')`),
    check('works_state_check', sql`${table.state} in ('active', 'retired', 'merged', 'excluded')`),
    check(
      'works_content_rating_check',
      sql`${table.contentRating} in ('safe', 'suggestive', 'erotica')`,
    ),
    check(
      'works_content_rating_source_check',
      sql`${table.contentRatingSource} in ('tag', 'mal', 'mangadex', 'manual')`,
    ),
    check(
      'works_merged_into_check',
      sql`(${table.state} = 'merged') = (${table.mergedInto} is not null)`,
    ),
  ],
);

/**
 * Anime dataset entry, an unmodified copy of a cedya77 line (ADR-016, V-01). Lists are `text[]`
 * columns, not child tables (D-38). Written only by `app_import`.
 */
export const animeDatasetEntries = app.table(
  'anime_dataset_entries',
  {
    workId: uuid('work_id')
      .primaryKey()
      .references(() => works.id),
    defaultTitle: text('default_title').notNull(),
    type: text('type'),
    episodes: integer('episodes'),
    status: text('status'),
    season: text('season'),
    year: integer('year'),
    pictureUrl: text('picture_url'),
    thumbnailUrl: text('thumbnail_url'),
    durationSeconds: integer('duration_seconds'),
    sources: text('sources').array().notNull(),
    synonyms: text('synonyms')
      .array()
      .notNull()
      .default(sql`'{}'`),
    tags: text('tags')
      .array()
      .notNull()
      .default(sql`'{}'`),
    studios: text('studios')
      .array()
      .notNull()
      .default(sql`'{}'`),
    producers: text('producers')
      .array()
      .notNull()
      .default(sql`'{}'`),
    relatedUrls: text('related_urls')
      .array()
      .notNull()
      .default(sql`'{}'`),
    fingerprint: text('fingerprint').notNull(),
    release: text('release').notNull(),
  },
  (table) => [
    index('anime_dataset_entries_year_season_idx').on(table.year, table.season),
    index('anime_dataset_entries_type_idx').on(table.type),
    index('anime_dataset_entries_status_idx').on(table.status),
    index('anime_dataset_entries_tags_idx').using('gin', table.tags),
    index('anime_dataset_entries_studios_idx').using(
      'gin',
      sql`app.normalize_array(${table.studios})`,
    ),
  ],
);

/** Dataset score, apart from the entry because it changes every week (D-38). */
export const animeDatasetScores = app.table(
  'anime_dataset_scores',
  {
    workId: uuid('work_id')
      .primaryKey()
      .references(() => animeDatasetEntries.workId, { onDelete: 'cascade' }),
    score: numeric('score', { precision: 4, scale: 2 }).notNull(),
  },
  (table) => [index('anime_dataset_scores_score_idx').on(table.score.desc())],
);

/** Import work table (D-29): one JSONL line of the release. `unlogged`, emptied by each import. */
export const animeDatasetLoadEntries = app.table(
  'anime_dataset_load_entries',
  {
    lineNo: integer('line_no').primaryKey(),
    sources: text('sources').array().notNull(),
    sourceIds: text('source_ids').array().notNull(),
    malIds: text('mal_ids').array().notNull(),
    fingerprint: text('fingerprint').notNull(),
    payload: jsonb('payload').notNull(),
  },
  (table) => [index('anime_dataset_load_entries_source_ids_idx').using('gin', table.sourceIds)],
);

/** Import work table (D-29): the dead entries of each provider. `unlogged`. */
export const animeDatasetLoadDead = app.table(
  'anime_dataset_load_dead',
  {
    source: text('source').notNull(),
    raw: text('raw').notNull(),
    sourceId: text('source_id').notNull(),
  },
  (table) => [primaryKey({ columns: [table.source, table.raw] })],
);

/** Title search index (DISC-01), derived from the dataset and rebuilt by the import. */
export const animeTitleSearch = app.table(
  'anime_title_search',
  {
    workId: uuid('work_id')
      .notNull()
      .references(() => works.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    titleNorm: text('title_norm').notNull(),
    isDefault: boolean('is_default').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workId, table.titleNorm] }),
    index('anime_title_trgm').using('gin', table.titleNorm.op('gin_trgm_ops')),
    index('anime_title_fts').using('gin', sql`to_tsvector('simple', ${table.titleNorm})`),
  ],
);

/** Our classification of the source tags (genre, theme…) and adult tags (D-39). */
export const tagClassifications = app.table(
  'tag_classifications',
  {
    source: text('source').notNull(),
    tag: text('tag').notNull(),
    category: text('category').notNull(),
    adult: text('adult'),
    labelFr: text('label_fr'),
    labelEn: text('label_en'),
    /** Key of the tag's group (T-313, `tag-labels.json`); null outside the list. */
    groupKey: text('group_key'),
    /** Structure tag: left out of `GET /tags` and of work pages (T-313). */
    hidden: boolean('hidden').notNull().default(false),
    /** Offered only as an exclusion, ignored in `genres` (T-313). */
    excludeOnly: boolean('exclude_only').notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.source, table.tag] }),
    index('tag_classifications_source_group_key_idx').on(table.source, table.groupKey),
    check(
      'tag_classifications_source_check',
      sql`${table.source} in ('anime_dataset', 'mangadex')`,
    ),
    check(
      'tag_classifications_category_check',
      sql`${table.category} in ('genre', 'theme', 'demographic', 'format', 'other')`,
    ),
    check('tag_classifications_adult_check', sql`${table.adult} in ('erotica', 'pornographic')`),
  ],
);

/** Document frequency of each tag for the TF-IDF of recommendations (ADR-019). */
export const tagFrequencies = app.table(
  'tag_frequencies',
  {
    source: text('source').notNull(),
    tag: text('tag').notNull(),
    workCount: integer('work_count').notNull(),
  },
  (table) => [primaryKey({ columns: [table.source, table.tag] })],
);

/** Corpus size N per source (D-35), computed again by each import. */
export const tagCorpus = app.table('tag_corpus', {
  source: text('source').primaryKey(),
  workCount: integer('work_count').notNull(),
});

/** Per-work corrections of the versioned adult list (D-39, V-02). */
export const adultOverrides = app.table(
  'adult_overrides',
  {
    source: text('source').notNull(),
    value: text('value').notNull(),
    classification: text('classification'),
    rule: text('rule').notNull(),
    note: text('note').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.source, table.value] }),
    check(
      'adult_overrides_classification_check',
      sql`${table.classification} in ('erotica', 'pornographic')`,
    ),
  ],
);

/** Durable minimal manga (SRC-03, ADR-015), refreshed from MangaDex by the API. */
export const mangaSnapshots = app.table(
  'manga_snapshots',
  {
    workId: uuid('work_id')
      .primaryKey()
      .references(() => works.id),
    mangadexId: uuid('mangadex_id').notNull().unique(),
    defaultTitle: text('default_title').notNull(),
    titles: jsonb('titles')
      .$type<Record<string, string>>()
      .notNull()
      .default(sql`'{}'`),
    coverFile: text('cover_file'),
    tags: text('tags')
      .array()
      .notNull()
      .default(sql`'{}'`),
    chapterCount: integer('chapter_count'),
    status: text('status'),
    demographic: text('demographic'),
    year: integer('year'),
    mangadexRating: numeric('mangadex_rating', { precision: 4, scale: 2 }),
    refreshedAt: timestamp('refreshed_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('manga_snapshots_tags_idx').using('gin', table.tags)],
);

/** External identifiers of a work. TMDB is not here but in `anime_tmdb_links` (D-41). */
export const externalIds = app.table(
  'external_ids',
  {
    workId: uuid('work_id')
      .notNull()
      .references(() => works.id, { onDelete: 'cascade' }),
    mediaType: text('media_type')
      .notNull()
      .references(() => mediaTypes.code),
    source: text('source').notNull(),
    value: text('value').notNull(),
    origin: text('origin').notNull(),
    verified: boolean('verified').notNull().default(true),
    createdAt: createdAt(),
  },
  (table) => [
    unique('external_ids_media_type_source_value_key').on(
      table.mediaType,
      table.source,
      table.value,
    ),
    index('external_ids_work_id_idx').on(table.workId),
    check(
      'external_ids_source_check',
      sql`${table.source} in ('mal', 'anilist', 'anidb', 'kitsu', 'anime_planet', 'anisearch', 'livechart', 'simkl', 'ann', 'animecountdown', 'mangadex', 'mangaupdates', 'wikidata')`,
    ),
    check(
      'external_ids_origin_check',
      sql`${table.origin} in ('dataset', 'mangadex', 'import', 'search', 'manual')`,
    ),
  ],
);

/**
 * Anime → TMDB mapping (D-41, V-03): one row per work, several works may share a TMDB entry.
 * Rows obtained from the TMDB API are revalidated after 5 months and purged after 6 (V-09).
 */
export const animeTmdbLinks = app.table(
  'anime_tmdb_links',
  {
    workId: uuid('work_id')
      .primaryKey()
      .references(() => works.id, { onDelete: 'cascade' }),
    tmdbKind: text('tmdb_kind').notNull(),
    tmdbId: integer('tmdb_id').notNull(),
    tmdbSeason: integer('tmdb_season'),
    tmdbSeasonId: integer('tmdb_season_id'),
    episodeOffset: integer('episode_offset'),
    origin: text('origin').notNull(),
    verified: boolean('verified').notNull(),
    mappingRef: text('mapping_ref'),
    checkedAt: timestamp('checked_at', { withTimezone: true }).notNull(),
    tmdbFetchedAt: timestamp('tmdb_fetched_at', { withTimezone: true }),
  },
  (table) => [
    index('anime_tmdb_links_tmdb_kind_tmdb_id_idx').on(table.tmdbKind, table.tmdbId),
    check('anime_tmdb_links_tmdb_kind_check', sql`${table.tmdbKind} in ('tv', 'movie')`),
    check(
      'anime_tmdb_links_origin_check',
      sql`${table.origin} in ('manual', 'wikidata', 'mapping', 'search')`,
    ),
    check(
      'anime_tmdb_links_movie_check',
      sql`${table.tmdbKind} = 'tv' or (${table.tmdbSeason} is null and ${table.tmdbSeasonId} is null and ${table.episodeOffset} is null)`,
    ),
  ],
);

/** Manual corrections, published in the ODbL modifications file (ADR-016). */
export const catalogCorrections = app.table('catalog_corrections', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  workId: uuid('work_id')
    .notNull()
    .references(() => works.id),
  field: text('field').notNull(),
  value: jsonb('value'),
  reason: text('reason').notNull(),
  createdAt: createdAt(),
});
