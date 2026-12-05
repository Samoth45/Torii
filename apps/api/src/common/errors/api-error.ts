// Expected HTTP failure, thrown by resultToHttp, guards and pipes, rendered by the global filter.
// It carries a stable code (specs 4.2) and machine-readable details, never a message for people.
import { errorCodes } from '@torii/shared';
import type { ErrorCode, ErrorDetails } from '@torii/shared';

export class ApiError extends Error {
  override readonly name = 'ApiError';
  readonly status: number;

  /** Throws a plain Error (a bug, hence a 500) for a code without HTTP status (per operation, redirect). */
  constructor(
    readonly code: ErrorCode,
    readonly details?: ErrorDetails,
  ) {
    super(code);
    const status = errorCodes[code].httpStatus;
    if (status === null) throw new Error(`Error code without HTTP status: ${code}`);
    this.status = status;
  }
}

/** Body of every error response (specs 4.1). */
export interface ErrorBody {
  readonly error: { readonly code: ErrorCode; readonly details?: ErrorDetails };
}

export const errorBody = (code: ErrorCode, details?: ErrorDetails): ErrorBody => ({
  error: details === undefined ? { code } : { code, details },
});
