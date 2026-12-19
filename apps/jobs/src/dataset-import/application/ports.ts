// Ports of the dataset import (ADR-027, D-30): the use case never sees HTTP or SQL.
import type { AdultList } from './adult-list.js';
import type { LoadEntry } from './dataset-line.js';
import type { TagLabels } from './tag-labels.js';

/** Stable codes written in `job_runs.error` (no message text). */
export type DatasetImportErrorCode =
  | 'DATASET_ASSET_MISSING'
  | 'DATASET_DIGEST_MISMATCH'
  | 'DATASET_METADATA_INVALID'
  | 'DATASET_SOURCE_UNAVAILABLE'
  | 'DATASET_UNMATCHED_URLS'
  | 'DATASET_ADULT_LIST_INVALID'
  | 'DATASET_TAG_LABELS_INVALID'
  | 'DATASET_IMPORT_FAILED';

export type SourceResult<T, E extends string = DatasetImportErrorCode> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

/**
 * The 5 dead entries files of a release, named after the provider, and the source they
 * stand for (specs 2.4, V-01 § 4).
 */
export const DEAD_ENTRIES_FILES = {
  anidb: 'anidb',
  anilist: 'anilist',
  animenewsnetwork: 'ann',
  kitsu: 'kitsu',
  myanimelist: 'mal',
} as const;

export type DeadEntriesProvider = keyof typeof DEAD_ENTRIES_FILES;

export interface DatasetFile {
  /** Lines of the JSONL file, the metadata line first. */
  lines(): AsyncIterable<string>;
  /** Whether the SHA-256 of the bytes read matches the asset digest; once `lines()` is read. */
  digestMatches(): boolean;
}

export interface DatasetSource {
  /** The JSONL of the latest release. */
  openEntries(): Promise<SourceResult<DatasetFile>>;
  /** The identifiers of a dead entries file, as given (e.g. `'10002'`). */
  deadEntries(provider: DeadEntriesProvider): Promise<SourceResult<readonly string[]>>;
}

/** The versioned adult list of the repository (D-39). */
export interface AdultListSource {
  read(): Promise<SourceResult<AdultList>>;
}

/** The versioned tag labels of the repository (T-313, specs 2.4). */
export interface TagLabelsSource {
  read(): Promise<SourceResult<TagLabels>>;
}

/** The adult classification of every dataset work, step 4 of specs 6.5 (D-39). */
export interface ClassificationCounts {
  /** Works whose `(state, content_rating, content_rating_source)` was written. */
  readonly reclassified: number;
  /** Overrides of the list whose identifier matches no anime work. */
  readonly unmatchedOverrides: number;
}

/** What the last successful import applied. */
export interface LastImport {
  readonly release: string;
  /** Null for a run before the adult list (T-302). */
  readonly adultListVersion: string | null;
  /** Null for a run before the tag labels (T-313). */
  readonly tagLabelsVersion: string | null;
}

/** What loading the tag labels leaves to complete (T-313, specs 6.5 step 5). */
export interface TagLabelCounts {
  /** Tags on at least 1 % of the active works with neither a group nor `hidden`. */
  readonly frequentTagsUnlabeled: number;
}

/** The lists loaded alone, on a release already imported. */
export interface ListCounts extends TagLabelCounts {
  /** Null when the adult list did not change: no work is classified again. */
  readonly classification: ClassificationCounts | null;
}

export interface DifferenceCounts {
  readonly added: number;
  readonly changed: number;
  readonly unchanged: number;
  readonly merged: number;
  readonly retired: number;
  /** Retired works with an identifier listed in the dead entries (V-01: they confirm, not detect). */
  readonly retiredConfirmedDead: number;
  /** Retired works found again in a line: back to `active`, their entry rewritten (T-302). */
  readonly reactivated: number;
}

export interface ApplyCounts extends DifferenceCounts, ClassificationCounts, TagLabelCounts {
  /** Rows of `anime_dataset_scores` inserted, changed or deleted. */
  readonly scoresUpdated: number;
}

export type RunCounters = Readonly<Record<string, string | number | boolean | readonly string[]>>;

export interface RunOutcome {
  readonly status: 'succeeded' | 'failed';
  readonly counters: RunCounters;
  readonly error?: DatasetImportErrorCode;
}

export interface ImportStore {
  /** A `job_runs` row for `dataset_import`, status `running`. */
  startRun(): Promise<number>;
  finishRun(runId: number, outcome: RunOutcome): Promise<void>;
  /** Release and list versions of the last successful import, or null. */
  lastImport(): Promise<LastImport | null>;
  clearWorkTables(): Promise<void>;
  loadEntries(entries: readonly LoadEntry[]): Promise<void>;
  loadDeadEntries(source: string, raws: readonly string[]): Promise<void>;
  /**
   * Steps 3 and 4 of specs 6.5 in one transaction: differences with the loaded release, then
   * only the changes written in the catalog, the tag labels, then the adult classification of
   * every dataset work by this list. On failure nothing is written.
   */
  applyRelease(release: string, adultList: AdultList, tagLabels: TagLabels): Promise<ApplyCounts>;
  /**
   * The lists alone, in one transaction, when only they changed since the last import: both are
   * loaded, and every dataset work is classified again when `reclassify` (new adult list, D-39).
   */
  reloadLists(adultList: AdultList, tagLabels: TagLabels, reclassify: boolean): Promise<ListCounts>;
  /** `pg_database_size` of the current database, in bytes (D-38). */
  databaseSize(): Promise<number>;
}

// --- Anime → TMDB mapping, step 6 of specs 6.5 (D-41, V-03) -------------------------------------

/** Stable codes of the mapping run, written in `job_runs.error`. */
export type TmdbMappingErrorCode = 'TMDB_SOURCE_UNAVAILABLE' | 'TMDB_MAPPING_FAILED';

/** Identifiers of the dataset that carry a mapping: MAL `P4086`, AniList `P8729`, AniDB `P5646`. */
export type WikidataKey = 'mal' | 'anilist' | 'anidb';

/**
 * One fact of a Wikidata item reached by a key: its TMDB series (`P4983`), movie (`P4947`) or
 * season (`P12558`, with the series of its parent item `P179` when it has none of its own).
 */
export interface WikidataStatement {
  readonly key: WikidataKey;
  /** The identifier of the key, e.g. `'5114'`. */
  readonly value: string;
  /** `Q…` */
  readonly item: string;
  readonly tv?: number;
  readonly movie?: number;
  readonly seasonId?: number;
  readonly parentTv?: number;
}

export interface WikidataSource {
  /** Every item carrying this key and a TMDB identifier: one SPARQL query, read in full. */
  statements(
    key: WikidataKey,
  ): Promise<SourceResult<readonly WikidataStatement[], TmdbMappingErrorCode>>;
}

/** The attributes of an `<anime>` of `anime-list-master.xml` we read (V-03 § 15.3). */
export interface AnimeListsEntry {
  readonly anidbId: string;
  readonly tmdbTv: number | null;
  /** A number, `a` (absolute numbering) or empty. */
  readonly tmdbSeason: string;
  readonly tmdbOffset: string;
  readonly tmdbMovies: readonly number[];
}

export interface AnimeListsFile {
  readonly sha256: string;
  readonly entries: readonly AnimeListsEntry[];
}

export interface AnimeListsSource {
  read(): Promise<SourceResult<AnimeListsFile, TmdbMappingErrorCode>>;
}

/** A dataset work as the mapping sees it. */
export interface MappedWork {
  readonly workId: string;
  /** `anime_dataset_entries.type`: TV, MOVIE, OVA, ONA, SPECIAL, UNKNOWN. */
  readonly type: string | null;
  readonly episodes: number | null;
}

export interface TmdbTarget {
  readonly kind: 'tv' | 'movie';
  readonly tmdbId: number;
  /** Season number (Anime-Lists); null for the whole series or a movie. */
  readonly season: number | null;
  /** TMDB season id (Wikidata `P12558`), converted to a number by the API on first use. */
  readonly seasonId: number | null;
  readonly offset: number | null;
}

export interface TmdbLink {
  readonly workId: string;
  readonly origin: 'wikidata' | 'mapping';
  readonly target: TmdbTarget;
  /** `wikidata:Q…` or `anime-lists:<sha256>`. */
  readonly ref: string;
}

export interface TmdbLinkPlan {
  /** Null when Wikidata was not read in full: its rows stay as they are. */
  readonly wikidata: readonly TmdbLink[] | null;
  /** Null when Anime-Lists was not read in full or is disabled. */
  readonly mapping: readonly TmdbLink[] | null;
  /** `TMDB_MAPPING_ANIME_LISTS = disabled`: every `mapping` row is deleted (D-41). */
  readonly animeListsEnabled: boolean;
}

export interface TmdbLinkCounts {
  readonly added: number;
  readonly updated: number;
  readonly deleted: number;
  /** Rows per origin once written. */
  readonly rowsByOrigin: Readonly<Record<string, number>>;
}

export interface TmdbLinkStore {
  /** A `job_runs` row for `tmdb_mapping`, status `running`. */
  startRun(): Promise<number>;
  finishRun(runId: number, outcome: TmdbRunOutcome): Promise<void>;
  /** Dataset works by their `dataset` identifiers `mal`, `anilist` and `anidb` (`source:value`). */
  datasetWorks(): Promise<ReadonlyMap<string, MappedWork>>;
  /** Writes the plan in one transaction, by priority, only the rows that change. */
  writeLinks(plan: TmdbLinkPlan): Promise<TmdbLinkCounts>;
}

export interface TmdbRunOutcome {
  readonly status: 'succeeded' | 'failed';
  readonly counters: RunCounters;
  readonly error?: TmdbMappingErrorCode;
}
