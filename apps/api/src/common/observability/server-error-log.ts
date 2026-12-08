// Journal `server_errors` (specs 2.7, ADR-024, D-48): unexpected errors and source errors, without
// personal data (NFR-RGPD-08, NFR-RES-04). Port of the journal and the scrubbing of each row.
import { redactIdSegments, scrubText } from '@torii/shared';
import type { ErrorCode } from '@torii/shared';

/** One row of `server_errors`, as written by the API. */
export interface ServerErrorRow {
  readonly code: ErrorCode;
  /** Route template (`GET /api/works/:workId`), never the real URL. */
  readonly route: string;
  readonly httpStatus: number;
  readonly traceId?: string | undefined;
  /** Filtered technical message. */
  readonly message?: string | undefined;
}

/** Port: appends one row. An adapter never throws (the journal must not hide the original error). */
export interface ServerErrorLog {
  append(row: ServerErrorRow): Promise<void>;
}

export const SERVER_ERROR_LOG = Symbol('SERVER_ERROR_LOG');

/** Last line of defense before the journal: identifiers, URLs, e-mails and IPs masked. */
export const scrubServerErrorRow = (row: ServerErrorRow): ServerErrorRow => ({
  code: row.code,
  route: redactIdSegments(row.route.replace(/[?#].*$/, '')),
  httpStatus: row.httpStatus,
  ...(row.traceId === undefined ? {} : { traceId: row.traceId }),
  ...(row.message === undefined ? {} : { message: scrubText(row.message) }),
});
