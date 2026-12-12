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

/** What failed when Redis did not answer (ADR-009 degraded mode). */
export type CacheOperation =
  | 'inbound-rate-limit'
  | 'outbound-token'
  | 'source-cache-read'
  | 'source-cache-write'
  | 'source-cache-lock'
  | 'source-pause';

/** Redis unreachable or Upstash quota exhausted: the API goes on in degraded mode (NFR-RES-01). */
export class CacheUnavailableError extends Error {
  override readonly name = 'CacheUnavailableError';

  constructor(readonly operation: CacheOperation) {
    super(`Redis unavailable during ${operation}`);
  }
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

  /**
   * Redis failed (specs 4.4): Sentry and logs, with the error name only. The Upstash message may
   * hold a key, and keys hold a user id or a hashed IP.
   */
  cacheUnavailable(operation: CacheOperation, error: unknown): void {
    const cause = error instanceof Error ? error.name : typeof error;
    this.logger.warn(`Redis unavailable during ${operation} (${cause}): degraded mode`);
    Sentry.withScope((scope) => {
      scope.setTag('code', 'CACHE_UNAVAILABLE');
      scope.setTag('cause', cause);
      Sentry.captureException(new CacheUnavailableError(operation));
    });
  }

  /**
   * A source refused us (MangaDex 429 or 403, specs 4.4) and is paused: a Sentry alert, since
   * insisting leads to a ban. Source name and status only.
   */
  sourcePaused(source: SourceName, httpStatus: number, seconds: number): void {
    this.logger.warn(`${source} answered ${httpStatus}: source paused for ${seconds} s`);
    Sentry.withScope((scope) => {
      scope.setTag('code', 'SOURCE_PAUSED');
      scope.setTag('source', source);
      scope.setTag('httpStatus', String(httpStatus));
      Sentry.captureMessage(`${source} paused for ${seconds} s after ${httpStatus}`, 'warning');
    });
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
