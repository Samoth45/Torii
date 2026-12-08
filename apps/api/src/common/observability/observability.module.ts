// Error reporting for every module (specs 6.3): Sentry and the `server_errors` journal.
import { Global, Module } from '@nestjs/common';
import type { DbClient } from '@torii/db';

import { DB } from '../db/db.module.js';
import { ErrorReporter } from './error-reporter.js';
import { DrizzleServerErrorLog } from './server-error-log.drizzle.js';
import { SERVER_ERROR_LOG } from './server-error-log.js';

@Global()
@Module({
  providers: [
    {
      provide: SERVER_ERROR_LOG,
      useFactory: (client: DbClient) => new DrizzleServerErrorLog(client.db),
      inject: [DB],
    },
    ErrorReporter,
  ],
  exports: [ErrorReporter],
})
export class ObservabilityModule {}
