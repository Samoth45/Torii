// Database clients of packages/db for the modules (specs 6.3, D-42). postgres.js opens no connection
// before the first query, so creating the clients costs nothing at cold start (ADR-003).
import { Global, Inject, Module } from '@nestjs/common';
import type { OnApplicationShutdown } from '@nestjs/common';
import { createDbClient } from '@torii/db';
import type { DbClient } from '@torii/db';

import { APP_CONFIG } from '../config/config.module.js';
import type { AppConfig } from '../config/env.js';

/** Client `db` (role app_api). */
export const DB = Symbol('DB');
/** Client `jobsDb` (role app_jobs), for /internal/cleanup. */
export const JOBS_DB = Symbol('JOBS_DB');

@Global()
@Module({
  providers: [
    {
      provide: DB,
      useFactory: (config: AppConfig) => createDbClient({ kind: 'api', url: config.DATABASE_URL }),
      inject: [APP_CONFIG],
    },
    {
      provide: JOBS_DB,
      useFactory: (config: AppConfig) =>
        createDbClient({ kind: 'jobs', url: config.JOBS_DATABASE_URL }),
      inject: [APP_CONFIG],
    },
  ],
  exports: [DB, JOBS_DB],
})
export class DbModule implements OnApplicationShutdown {
  constructor(
    @Inject(DB) private readonly db: DbClient,
    @Inject(JOBS_DB) private readonly jobsDb: DbClient,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([this.db.close(), this.jobsDb.close()]);
  }
}
