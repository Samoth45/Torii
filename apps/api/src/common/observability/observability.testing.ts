// Test double of the observability module: the journal in memory, no database (unit tests).
import { Global, Module } from '@nestjs/common';

import { ErrorReporter } from './error-reporter.js';
import { SERVER_ERROR_LOG } from './server-error-log.js';
import type { ServerErrorLog, ServerErrorRow } from './server-error-log.js';

export class InMemoryServerErrorLog implements ServerErrorLog {
  readonly rows: ServerErrorRow[] = [];

  append(row: ServerErrorRow): Promise<void> {
    this.rows.push(row);
    return Promise.resolve();
  }
}

/** Global module with an in-memory journal: read it through `TestObservabilityModule.log`. */
@Global()
@Module({
  providers: [
    { provide: SERVER_ERROR_LOG, useFactory: () => TestObservabilityModule.log },
    ErrorReporter,
  ],
  exports: [ErrorReporter],
})
export class TestObservabilityModule {
  static log = new InMemoryServerErrorLog();
}
