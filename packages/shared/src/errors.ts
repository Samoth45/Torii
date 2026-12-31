// Stable error codes (specs/tech/04-api.md §4.2, NFR-MAINT-05, NFR-I18N-04).
// Append-only: never rename, delete or reuse a code with another meaning. A definition carries
// no message text: the client translates `errors.<CODE>` (apps/web/messages, T-111).
import { z } from 'zod';

export interface ErrorCodeDefinition {
  /** HTTP status of the response, or null when the code never sets one. */
  readonly httpStatus: number | null;
  /** Can appear in a push result for one operation (`outcome: 'rejected'`). */
  readonly perOperation: boolean;
  /** Sent in the redirection of the OAuth flow, not in a JSON response. */
  readonly redirect: boolean;
}

const http = (httpStatus: number): ErrorCodeDefinition => ({
  httpStatus,
  perOperation: false,
  redirect: false,
});
const httpAndOperation = (httpStatus: number): ErrorCodeDefinition => ({
  httpStatus,
  perOperation: true,
  redirect: false,
});
const operation: ErrorCodeDefinition = { httpStatus: null, perOperation: true, redirect: false };
const redirect: ErrorCodeDefinition = { httpStatus: null, perOperation: false, redirect: true };

export const errorCodes = {
  AUTH_REQUIRED: http(401),
  ORIGIN_REJECTED: http(403),
  FORBIDDEN: http(403),
  VALIDATION_FAILED: http(400),
  CONFIRMATION_REQUIRED: http(400),
  NOT_FOUND: http(404),
  WORK_NOT_FOUND: httpAndOperation(404),
  SCORE_OUT_OF_RANGE: operation,
  PROGRESS_INVALID: operation,
  STATUS_INVALID: operation,
  DATES_INCONSISTENT: operation,
  COMMENT_TOO_LONG: operation,
  PREFERENCE_INVALID: operation,
  BATCH_TOO_LARGE: http(413),
  RATE_LIMITED: http(429),
  SYNC_RESYNC_REQUIRED: http(410),
  SOURCE_UNAVAILABLE: httpAndOperation(503),
  OAUTH_STATE_INVALID: redirect,
  OAUTH_FAILED: redirect,
  INTERNAL_ERROR: http(500),
  AUTHOR_NOT_FOUND: http(404),
  STUDIO_NOT_FOUND: http(404),
} as const satisfies Record<string, ErrorCodeDefinition>;

export type ErrorCode = keyof typeof errorCodes;

export const errorCodeSchema = z.enum(Object.keys(errorCodes) as [ErrorCode, ...ErrorCode[]]);
