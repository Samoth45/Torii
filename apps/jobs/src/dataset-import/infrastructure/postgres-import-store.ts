// Adapter of the ImportStore port on `packages/db` (D-30), role `app_import` through the session
// pooler (D-42). The work tables are `unlogged` and written by this role only (2.2, 2.4).
import { schema } from '@torii/db';
import type { Db } from '@torii/db';
import { and, desc, eq, sql } from 'drizzle-orm';

import type { AdultList } from '../application/adult-list.js';
import type { LoadEntry } from '../application/dataset-line.js';
import type { TagLabels } from '../application/tag-labels.js';
import type {
  ApplyCounts,
  ClassificationCounts,
  ImportStore,
  LastImport,
  ListCounts,
  RunOutcome,
} from '../application/ports.js';
import { classifyWorks, loadAdultList } from './adult-classification.js';
import { applyDifferences, refreshTagFrequencies } from './apply.js';
import { countDifferences, planDifferences } from './differences.js';
import { importTransaction } from './import-transaction.js';
import { countFrequentTagsUnlabeled, loadTagLabels } from './tag-labels-load.js';

const { animeDatasetLoadDead, animeDatasetLoadEntries, jobRuns } = schema;

/** Dead entries per insert: about 270 000 identifiers in a release (V-01 § 4). */
const DEAD_BATCH_SIZE = 5_000;

export const DATASET_IMPORT_JOB = 'dataset_import';

export class PostgresImportStore implements ImportStore {
  constructor(private readonly db: Db) {}

  async startRun(): Promise<number> {
    const [run] = await this.db
      .insert(jobRuns)
      .values({ job: DATASET_IMPORT_JOB })
      .returning({ id: jobRuns.id });
    if (run === undefined) throw new Error('No job run');
    return run.id;
  }

  async finishRun(runId: number, outcome: RunOutcome): Promise<void> {
    await this.db
      .update(jobRuns)
      .set({
        status: outcome.status,
        counters: outcome.counters,
        error: outcome.error ?? null,
        finishedAt: sql`now()`,
      })
      .where(eq(jobRuns.id, runId));
  }

  async lastImport(): Promise<LastImport | null> {
    const [run] = await this.db
      .select({
        release: sql<string | null>`${jobRuns.counters} ->> 'release'`,
        adultListVersion: sql<string | null>`${jobRuns.counters} ->> 'adult_list_version'`,
        tagLabelsVersion: sql<string | null>`${jobRuns.counters} ->> 'tag_labels_version'`,
      })
      .from(jobRuns)
      .where(and(eq(jobRuns.job, DATASET_IMPORT_JOB), eq(jobRuns.status, 'succeeded')))
      .orderBy(desc(jobRuns.startedAt), desc(jobRuns.id))
      .limit(1);
    if (run?.release == null) return null;
    return {
      release: run.release,
      adultListVersion: run.adultListVersion,
      tagLabelsVersion: run.tagLabelsVersion,
    };
  }

  async clearWorkTables(): Promise<void> {
    await this.db.execute(sql`truncate ${animeDatasetLoadEntries}, ${animeDatasetLoadDead}`);
  }

  async loadEntries(entries: readonly LoadEntry[]): Promise<void> {
    if (entries.length === 0) return;
    await this.db.insert(animeDatasetLoadEntries).values(
      entries.map((entry) => ({
        lineNo: entry.lineNo,
        sources: [...entry.sources],
        sourceIds: [...entry.sourceIds],
        malIds: [...entry.malIds],
        fingerprint: entry.fingerprint,
        payload: entry.payload,
      })),
    );
  }

  async loadDeadEntries(source: string, raws: readonly string[]): Promise<void> {
    for (let start = 0; start < raws.length; start += DEAD_BATCH_SIZE) {
      await this.db
        .insert(animeDatasetLoadDead)
        .values(
          raws
            .slice(start, start + DEAD_BATCH_SIZE)
            .map((raw) => ({ source, raw, sourceId: `${source}:${raw}` })),
        )
        .onConflictDoNothing();
    }
  }

  async applyRelease(
    release: string,
    adultList: AdultList,
    tagLabels: TagLabels,
  ): Promise<ApplyCounts> {
    await this.db.execute(sql`analyze ${animeDatasetLoadEntries}, ${animeDatasetLoadDead}`);
    return importTransaction(this.db, async (tx) => {
      await planDifferences(tx);
      const differences = await countDifferences(tx);
      const scoresUpdated = await applyDifferences(tx, release);
      await loadTagLabels(tx, tagLabels);
      await loadAdultList(tx, adultList);
      const classification = await classifyWorks(tx);
      await refreshTagFrequencies(tx);
      const frequentTagsUnlabeled = await countFrequentTagsUnlabeled(tx);
      return { ...differences, scoresUpdated, ...classification, frequentTagsUnlabeled };
    });
  }

  async reloadLists(
    adultList: AdultList,
    tagLabels: TagLabels,
    reclassify: boolean,
  ): Promise<ListCounts> {
    return importTransaction(this.db, async (tx) => {
      await loadTagLabels(tx, tagLabels);
      await loadAdultList(tx, adultList);
      let classification: ClassificationCounts | null = null;
      if (reclassify) {
        classification = await classifyWorks(tx);
        await refreshTagFrequencies(tx);
      }
      return { classification, frequentTagsUnlabeled: await countFrequentTagsUnlabeled(tx) };
    });
  }

  async databaseSize(): Promise<number> {
    const [row] = await this.db.execute<{ size: number }>(
      sql`select pg_database_size(current_database())::float8 as size`,
    );
    if (row === undefined) throw new Error('No database size');
    return row.size;
  }
}
