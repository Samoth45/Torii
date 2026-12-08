// Anime → TMDB mapping, step 6 of specs 6.5 (D-41, V-03): run every week, even when the dataset
// release was already imported, in its own transaction and its own `job_runs` row (`tmdb_mapping`).
// A source not read in full keeps its rows; the run is then `failed` so that it is seen.
import type {
  AnimeListsSource,
  RunCounters,
  TmdbLinkStore,
  TmdbMappingErrorCode,
  WikidataKey,
  WikidataSource,
  WikidataStatement,
} from './ports.js';
import { buildAnimeListsLinks, buildWikidataLinks } from './tmdb-links.js';

const WIKIDATA_KEYS: readonly WikidataKey[] = ['mal', 'anilist', 'anidb'];

export interface MapAnimeToTmdbDependencies {
  readonly wikidata: WikidataSource;
  readonly animeLists: AnimeListsSource;
  readonly store: TmdbLinkStore;
  /** `TMDB_MAPPING_ANIME_LISTS = enabled` (D-41). */
  readonly animeListsEnabled: boolean;
}

export interface TmdbMappingReport {
  readonly status: 'succeeded' | 'failed';
  readonly counters: RunCounters;
  readonly error?: TmdbMappingErrorCode;
  readonly cause?: unknown;
}

export const mapAnimeToTmdb = async ({
  wikidata,
  animeLists,
  store,
  animeListsEnabled,
}: MapAnimeToTmdbDependencies): Promise<TmdbMappingReport> => {
  const runId = await store.startRun();
  const counters: Record<string, RunCounters[string]> = {};
  const finish = async (report: TmdbMappingReport): Promise<TmdbMappingReport> => {
    const { cause: _cause, ...outcome } = report;
    await store.finishRun(runId, outcome);
    return report;
  };

  try {
    const failedSources: string[] = [];
    const works = await store.datasetWorks();

    const statements: WikidataStatement[] = [];
    for (const key of WIKIDATA_KEYS) {
      const read = await wikidata.statements(key);
      if (!read.ok) {
        failedSources.push('wikidata');
        break;
      }
      statements.push(...read.value);
    }
    const fromWikidata = failedSources.includes('wikidata')
      ? null
      : buildWikidataLinks(statements, works);
    if (fromWikidata !== null)
      Object.assign(counters, {
        wikidata_statements: statements.length,
        wikidata_conflicts_resolved_by_type: fromWikidata.conflicts.resolvedByType,
        wikidata_conflicts_ignored: fromWikidata.conflicts.ignored,
        wikidata_conflicts_ignored_sample: fromWikidata.conflicts.ignoredSample,
      });

    let fromAnimeLists: ReturnType<typeof buildAnimeListsLinks> | null = null;
    if (animeListsEnabled) {
      const read = await animeLists.read();
      if (read.ok) {
        fromAnimeLists = buildAnimeListsLinks(read.value, works);
        Object.assign(counters, {
          anime_lists_entries: read.value.entries.length,
          multiple_movies: fromAnimeLists.multipleMovies,
          season_zero_movies_skipped: fromAnimeLists.seasonZeroMoviesSkipped,
          mapping_conflicts_resolved_by_type: fromAnimeLists.conflicts.resolvedByType,
          mapping_conflicts_ignored: fromAnimeLists.conflicts.ignored,
          mapping_conflicts_ignored_sample: fromAnimeLists.conflicts.ignoredSample,
        });
      } else failedSources.push('anime_lists');
    }
    counters['anime_lists'] = animeListsEnabled ? 'enabled' : 'disabled';

    const written = await store.writeLinks({
      wikidata: fromWikidata?.links ?? null,
      mapping: fromAnimeLists?.links ?? null,
      animeListsEnabled,
    });
    Object.assign(counters, {
      added: written.added,
      updated: written.updated,
      deleted: written.deleted,
      failed_sources: failedSources,
    });
    for (const [origin, rows] of Object.entries(written.rowsByOrigin))
      counters[`rows_${origin}`] = rows;

    return await finish(
      failedSources.length > 0
        ? { status: 'failed', counters, error: 'TMDB_SOURCE_UNAVAILABLE' }
        : { status: 'succeeded', counters },
    );
  } catch (error) {
    return finish({ status: 'failed', counters, error: 'TMDB_MAPPING_FAILED', cause: error });
  }
};
