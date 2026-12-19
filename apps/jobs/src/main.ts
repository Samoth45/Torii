// Entry point of the weekly run (`dataset-import.yml`, specs 6.5, 8.1): the dataset import, then
// the anime → TMDB mapping, which runs even when the release was already imported or the import
// failed (its own transaction and `job_runs` row). Exits non-zero when either run failed
// (`runWeekly`).
import { setTimeout as sleep } from 'node:timers/promises';

import { createDbClient } from '@torii/db';

import { parseEnv } from './config/env.js';
import { importDataset } from './dataset-import/application/import-dataset.js';
import { mapAnimeToTmdb } from './dataset-import/application/map-anime-to-tmdb.js';
import { runWeekly } from './dataset-import/application/weekly-run.js';
import { AnimeListsXmlSource } from './dataset-import/infrastructure/anime-lists-source.js';
import { FileAdultListSource } from './dataset-import/infrastructure/file-adult-list-source.js';
import { FileTagLabelsSource } from './dataset-import/infrastructure/file-tag-labels-source.js';
import { GithubReleaseSource } from './dataset-import/infrastructure/github-release-source.js';
import { PostgresImportStore } from './dataset-import/infrastructure/postgres-import-store.js';
import { PostgresTmdbLinkStore } from './dataset-import/infrastructure/postgres-tmdb-link-store.js';
import { WikidataSparqlSource } from './dataset-import/infrastructure/wikidata-source.js';

/**
 * Connections of the import client: every step is sequential, one connection is enough and stays
 * far below the pool of 15 server connections per role of the session pooler (D-42).
 */
export const IMPORT_POOL_MAX = 1;

const main = async (): Promise<number> => {
  const env = parseEnv(process.env);
  const client = createDbClient({
    kind: 'import',
    url: env.IMPORT_DATABASE_URL,
    max: IMPORT_POOL_MAX,
  });
  try {
    const { dataset, mapping, exitCode } = await runWeekly({
      importDataset: () =>
        importDataset({
          source: new GithubReleaseSource({
            fetch,
            userAgent: env.JOBS_USER_AGENT,
            ...(env.GITHUB_TOKEN === undefined ? {} : { token: env.GITHUB_TOKEN }),
          }),
          store: new PostgresImportStore(client.db),
          adultList: new FileAdultListSource(),
          tagLabels: new FileTagLabelsSource(),
        }),
      mapAnimeToTmdb: () =>
        mapAnimeToTmdb({
          wikidata: new WikidataSparqlSource({
            fetch,
            userAgent: env.JOBS_USER_AGENT,
            wait: (milliseconds) => sleep(milliseconds),
          }),
          animeLists: new AnimeListsXmlSource({ fetch, userAgent: env.JOBS_USER_AGENT }),
          store: new PostgresTmdbLinkStore(client.db),
          animeListsEnabled: env.TMDB_MAPPING_ANIME_LISTS === 'enabled',
        }),
    });
    for (const [job, report] of [
      ['dataset_import', dataset],
      ['tmdb_mapping', mapping],
    ] as const) {
      // Counters and codes only, never a secret.
      console.log(
        JSON.stringify({
          job,
          status: report.status,
          error: report.error,
          counters: report.counters,
        }),
      );
      if (report.cause !== undefined) console.error(report.cause);
    }
    return exitCode;
  } finally {
    await client.close();
  }
};

process.exitCode = await main();
