// Global filter (ADR-027 §4, specs 4.1): every error response is `{ error: { code, details? } }`
// with a stable code, never a message (NFR-I18N-04). An unexpected exception gives
// `500 INTERNAL_ERROR` without detail, reported to Sentry and `server_errors` (T-110, D-48).
import { Catch, HttpException, Inject, Logger } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { ErrorCode, ErrorDetails } from '@torii/shared';

import { ErrorReporter } from '../observability/error-reporter.js';
import { ApiError, errorBody } from './api-error.js';

interface HttpResponse {
  headersSent: boolean;
  status(code: number): { json(body: unknown): unknown };
}

interface HttpRequest {
  method?: string;
  route?: { path?: string };
}

interface ResolvedError {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details?: ErrorDetails;
}

const INTERNAL_ERROR: ResolvedError = { status: 500, code: 'INTERNAL_ERROR' };

/** Status of a NestJS or Express error → code of specs 4.2. Other statuses are unexpected. */
const CODE_BY_STATUS: Readonly<Record<number, ErrorCode>> = {
  400: 'VALIDATION_FAILED',
  401: 'AUTH_REQUIRED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  413: 'BATCH_TOO_LARGE',
  429: 'RATE_LIMITED',
};

/** body-parser errors (invalid JSON, body too large) carry a status but are not HttpExceptions. */
const statusOf = (exception: unknown): number | undefined => {
  if (exception instanceof HttpException) return exception.getStatus();
  if (exception instanceof Error && 'type' in exception && 'status' in exception) {
    const { type, status } = exception;
    if (typeof type === 'string' && type.startsWith('entity.') && typeof status === 'number') {
      return status;
    }
  }
  return undefined;
};

const resolve = (exception: unknown): ResolvedError | undefined => {
  if (exception instanceof ApiError) {
    const { status, code, details } = exception;
    return details === undefined ? { status, code } : { status, code, details };
  }
  const status = statusOf(exception);
  const code = status === undefined ? undefined : CODE_BY_STATUS[status];
  return status === undefined || code === undefined ? undefined : { status, code };
};

/** Error name and stack frames only: the message may hold personal data (NFR-RGPD-08). */
const describe = (exception: unknown): string => {
  if (!(exception instanceof Error)) return typeof exception;
  const frames = (exception.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line));
  return [exception.name, ...frames].join('\n');
};

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('GlobalExceptionFilter');

  constructor(@Inject(ErrorReporter) private readonly reporter: ErrorReporter) {}

  /** Async: the report is written before the response, a serverless function may stop after it. */
  async catch(exception: unknown, host: ArgumentsHost): Promise<void> {
    const http = host.switchToHttp();
    const response = http.getResponse<HttpResponse>();
    const resolved = resolve(exception);
    if (resolved === undefined) {
      const request = http.getRequest<HttpRequest>();
      // Route template, not the URL: no identifier, no query string.
      const route = `${request.method ?? '?'} ${request.route?.path ?? '(no route)'}`;
      this.logger.error(`Unexpected exception on ${route}\n${describe(exception)}`);
      try {
        await this.reporter.unexpected(exception, route);
      } catch {
        // Reporting must never prevent the 500 response.
      }
    }
    if (response.headersSent) return;
    const { status, code, details }: ResolvedError = resolved ?? INTERNAL_ERROR;
    response.status(status).json(errorBody(code, details));
  }
}
