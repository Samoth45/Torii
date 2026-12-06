// Reports errors to Sentry and to `server_errors` (ADR-024, D-48). Unexpected errors (500) go to
// both; source errors (NFR-RES-04, adapters of T-305) go to the journal only, as they are expected.
import { Inject, Injectable, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import type { ErrorCode } from '@torii/shared';

import { SERVER_ERROR_LOG, scrubServerErrorRow } from './server-error-log.js';
import type { ServerErrorLog } from './server-error-log.js';

/** Source names of specs 4.4 (adapters of T-305). */
export type SourceName = 'mangadex' | 'jikan' | 'tmdb' | 'wikidata';

export interface SourceErrorReport {
  readonly source: SourceName;
  readonly code: Extract<ErrorCode, 'SOURCE_UNAVAILABLE'>;
  /** Route template of the request that called the source. */
  readonly route: string;
  readonly httpStatus: number;
  readonly error: unknown;
}

/** Error name and message only, never the stack nor the request: the row is scrubbed after. */
const technicalMessage = (error: unknown): string =>
  error instanceof Error ? `${error.name}: ${error.message}` : typeof error;

const currentTraceId = (): string | undefined =>
  Sentry.isEnabled() ? Sentry.getCurrentScope().getPropagationContext().traceId : undefined;

@Injectable()
export class ErrorReporter {
  private readonly logger = new Logger('ErrorReporter');

  constructor(@Inject(SERVER_ERROR_LOG) private readonly log: ServerErrorLog) {}

  /** An unexpected exception answered with `500 INTERNAL_ERROR`. */
  async unexpected(exception: unknown, route: string): Promise<void> {
    Sentry.withScope((scope) => {
      scope.setTransactionName(route);
      scope.setTag('code', 'INTERNAL_ERROR');
      Sentry.captureException(exception);
    });
    await this.log.append(
      scrubServerErrorRow({
        code: 'INTERNAL_ERROR',
        route,
        httpStatus: 500,
        traceId: currentTraceId(),
        message: technicalMessage(exception),
      }),
    );
  }

  /** A failed call to an external source (NFR-RES-04): journal and logs, not Sentry. */
  async sourceError(report: SourceErrorReport): Promise<void> {
    const row = scrubServerErrorRow({
      code: report.code,
      route: report.route,
      httpStatus: report.httpStatus,
      traceId: currentTraceId(),
      message: `${report.source} ${technicalMessage(report.error)}`,
    });
    this.logger.warn(`${row.code} on ${row.route}: ${row.message ?? ''}`);
    await this.log.append(row);
  }
}
