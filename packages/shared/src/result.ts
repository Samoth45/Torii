// Expected failures are values, not exceptions (ADR-027 §4, D-11, specs 6.3). Home-made, no neverthrow.
// The error is a stable code (errors.ts); `details` carries machine-readable data only, never text.
import type { ErrorCode } from './errors.js';

export type ErrorDetails = Readonly<Record<string, unknown>>;

export type Ok<T> = { readonly ok: true; readonly value: T };
export type Err<E extends ErrorCode = ErrorCode> = {
  readonly ok: false;
  readonly error: E;
  readonly details?: ErrorDetails;
};
export type Result<T, E extends ErrorCode = ErrorCode> = Ok<T> | Err<E>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });

export const err = <E extends ErrorCode>(error: E, details?: ErrorDetails): Err<E> =>
  details === undefined ? { ok: false, error } : { ok: false, error, details };
