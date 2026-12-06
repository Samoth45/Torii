// Drizzle adapter of the ServerErrorLog port (role app_api: INSERT only, specs 2.2).
import { Logger } from '@nestjs/common';
import { schema } from '@torii/db';
import type { Db } from '@torii/db';

import type { ServerErrorLog, ServerErrorRow } from './server-error-log.js';

export class DrizzleServerErrorLog implements ServerErrorLog {
  private readonly logger = new Logger('ServerErrorLog');

  constructor(private readonly db: Db) {}

  async append(row: ServerErrorRow): Promise<void> {
    try {
      await this.db.insert(schema.serverErrors).values({
        code: row.code,
        route: row.route,
        httpStatus: row.httpStatus,
        traceId: row.traceId ?? null,
        message: row.message ?? null,
      });
    } catch (error) {
      // Database down: the error is still in the logs and in Sentry.
      this.logger.warn(
        `server_errors not written: ${error instanceof Error ? error.name : 'error'}`,
      );
    }
  }
}
