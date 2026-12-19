// Dataset import, steps 1 to 5 of specs 6.5 (ADR-013, D-29, D-38): load the release into the work
// tables, then compute and apply the differences in one transaction, with the adult classification
// of the versioned list (D-39) and the tag labels (T-313). A release already imported loads the
// lists again when one of them changed, without loading anything of the release.
import { parseEntryLine, parseMetadataLine } from './dataset-line.js';
import type { LoadEntry } from './dataset-line.js';
import { DEAD_ENTRIES_FILES } from './ports.js';
import type {
  AdultListSource,
  ClassificationCounts,
  DatasetImportErrorCode,
  DatasetSource,
  DeadEntriesProvider,
  ImportStore,
  RunCounters,
  TagLabelsSource,
} from './ports.js';

/** Above this share of unrecognized `sources` and `relatedAnime` URLs, the import fails (6.5). */
export const UNMATCHED_URLS_LIMIT = 0.001;

/** Lines per insert into `anime_dataset_load_entries` (6.5). */
export const LOAD_BATCH_SIZE = 1_000;

/** Unknown image hosts named in the counters, at most. */
const IMAGE_HOST_NAMES_LIMIT = 20;

export interface ImportDatasetDependencies {
  readonly source: DatasetSource;
  readonly store: ImportStore;
  readonly adultList: AdultListSource;
  readonly tagLabels: TagLabelsSource;
}

export interface ImportReport {
  readonly status: 'succeeded' | 'failed';
  readonly counters: RunCounters;
  readonly error?: DatasetImportErrorCode;
  /** The unexpected exception behind `DATASET_IMPORT_FAILED`, for the logs of the run. */
  readonly cause?: unknown;
}

class ImportFailure extends Error {
  constructor(readonly code: DatasetImportErrorCode) {
    super(code);
  }
}

const classificationCounters = (counts: ClassificationCounts): RunCounters => ({
  reclassified: counts.reclassified,
  unmatched_overrides: counts.unmatchedOverrides,
});

export const importDataset = async ({
  source,
  store,
  adultList,
  tagLabels,
}: ImportDatasetDependencies): Promise<ImportReport> => {
  const runId = await store.startRun();
  const counters: Record<string, RunCounters[string]> = {};
  let loading = false;
  const finish = async (report: ImportReport): Promise<ImportReport> => {
    const { cause: _cause, ...outcome } = report;
    await store.finishRun(runId, outcome);
    return report;
  };

  try {
    const listed = await adultList.read();
    if (!listed.ok) throw new ImportFailure(listed.error);
    const list = listed.value;
    counters['adult_list_version'] = list.version;
    const labelsRead = await tagLabels.read();
    if (!labelsRead.ok) throw new ImportFailure(labelsRead.error);
    const labels = labelsRead.value;
    counters['tag_labels_version'] = labels.version;

    const opened = await source.openEntries();
    if (!opened.ok) throw new ImportFailure(opened.error);
    const file = opened.value;

    let release = '';
    let lineNo = -1;
    let entries = 0;
    let urls = 0;
    let unmatchedUrls = 0;
    const imageHosts = new Set<string>();
    let batch: LoadEntry[] = [];

    for await (const line of file.lines()) {
      lineNo += 1;
      if (lineNo === 0) {
        const metadata = parseMetadataLine(line);
        if (metadata === null) throw new ImportFailure('DATASET_METADATA_INVALID');
        release = metadata.release;
        counters['release'] = release;
        counters['last_update'] = metadata.lastUpdate;
        const last = await store.lastImport();
        if (last?.release === metadata.release) {
          const adultChanged = last.adultListVersion !== list.version;
          if (!adultChanged && last.tagLabelsVersion === labels.version) {
            counters['skipped'] = true;
            return await finish({ status: 'succeeded', counters });
          }
          // Only the lists changed: nothing of the release is loaded. A new adult list classifies
          // every work again (D-39), new tag labels alone do not.
          counters['skipped'] = false;
          counters['lists_only'] = true;
          const reloaded = await store.reloadLists(list, labels, adultChanged);
          if (reloaded.classification !== null) {
            counters['adult_list_only'] = true;
            Object.assign(counters, classificationCounters(reloaded.classification));
          }
          counters['frequent_tags_unlabeled'] = reloaded.frequentTagsUnlabeled;
          counters['db_size_bytes'] = await store.databaseSize();
          return await finish({ status: 'succeeded', counters });
        }
        counters['skipped'] = false;
        loading = true;
        await store.clearWorkTables();
        continue;
      }
      if (line.trim() === '') continue;
      const parsed = parseEntryLine(line, lineNo);
      entries += 1;
      urls += parsed.urls;
      unmatchedUrls += parsed.unmatchedUrls;
      for (const host of parsed.unknownImageHosts) imageHosts.add(host);
      batch.push(parsed.entry);
      if (batch.length === LOAD_BATCH_SIZE) {
        await store.loadEntries(batch);
        batch = [];
      }
    }
    if (lineNo < 0) throw new ImportFailure('DATASET_METADATA_INVALID');
    if (batch.length > 0) await store.loadEntries(batch);

    Object.assign(counters, {
      lines: entries,
      urls,
      unmatched_urls: unmatchedUrls,
      unknown_image_hosts: imageHosts.size,
      unknown_image_host_names: [...imageHosts].sort().slice(0, IMAGE_HOST_NAMES_LIMIT),
    });
    if (!file.digestMatches()) throw new ImportFailure('DATASET_DIGEST_MISMATCH');
    if (urls > 0 && unmatchedUrls / urls > UNMATCHED_URLS_LIMIT)
      throw new ImportFailure('DATASET_UNMATCHED_URLS');

    let deadEntries = 0;
    for (const provider of Object.keys(DEAD_ENTRIES_FILES) as DeadEntriesProvider[]) {
      const dead = await source.deadEntries(provider);
      if (!dead.ok) throw new ImportFailure(dead.error);
      await store.loadDeadEntries(DEAD_ENTRIES_FILES[provider], dead.value);
      deadEntries += dead.value.length;
    }
    counters['dead_entries'] = deadEntries;

    const applied = await store.applyRelease(release, list, labels);
    Object.assign(counters, {
      added: applied.added,
      changed: applied.changed,
      unchanged: applied.unchanged,
      merged: applied.merged,
      retired: applied.retired,
      retired_confirmed_dead: applied.retiredConfirmedDead,
      reactivated: applied.reactivated,
      scores_updated: applied.scoresUpdated,
      ...classificationCounters(applied),
      frequent_tags_unlabeled: applied.frequentTagsUnlabeled,
    });
    await store.clearWorkTables();
    counters['db_size_bytes'] = await store.databaseSize();
    return await finish({ status: 'succeeded', counters });
  } catch (error) {
    const code = error instanceof ImportFailure ? error.code : 'DATASET_IMPORT_FAILED';
    if (loading) await store.clearWorkTables().catch(() => undefined);
    return finish(
      error instanceof ImportFailure
        ? { status: 'failed', counters, error: code }
        : { status: 'failed', counters, error: code, cause: error },
    );
  }
};
