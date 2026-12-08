// Ports of the dataset import (ADR-027, D-30): the use case never sees HTTP or SQL.
import type { LoadEntry } from './dataset-line.js';

/** Stable codes written in `job_runs.error` (no message text). */
export type DatasetImportErrorCode =
  | 'DATASET_ASSET_MISSING'
  | 'DATASET_DIGEST_MISMATCH'
  | 'DATASET_METADATA_INVALID'
  | 'DATASET_SOURCE_UNAVAILABLE'
  | 'DATASET_UNMATCHED_URLS'
  | 'DATASET_IMPORT_FAILED';

export type SourceResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: DatasetImportErrorCode };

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

export interface ApplyCounts extends DifferenceCounts {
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
  /** Release of the last successful import, or null. */
  lastImportedRelease(): Promise<string | null>;
  clearWorkTables(): Promise<void>;
  loadEntries(entries: readonly LoadEntry[]): Promise<void>;
  loadDeadEntries(source: string, raws: readonly string[]): Promise<void>;
  /**
   * Steps 3 and 4 of specs 6.5 in one transaction: differences with the loaded release, then
   * only the changes written in the catalog. On failure nothing is written.
   */
  applyRelease(release: string): Promise<ApplyCounts>;
  /** `pg_database_size` of the current database, in bytes (D-38). */
  databaseSize(): Promise<number>;
}
