import { err, ok } from '@torii/shared';
import { describe, expect, it } from 'vitest';

import { ApiError } from './api-error.js';
import { resultToHttp } from './result-to-http.js';

describe('resultToHttp', () => {
  it('[ADR-027] returns the value of a success', () => {
    expect(resultToHttp(ok({ id: 'a:1' }))).toEqual({ id: 'a:1' });
  });

  it('[ADR-027] turns an expected failure into an ApiError with the status of specs 4.2', () => {
    const run = () => resultToHttp(err('RATE_LIMITED', { retryAfter: 30 }));

    expect(run).toThrow(ApiError);
    expect(run).toThrow(
      expect.objectContaining({ code: 'RATE_LIMITED', status: 429, details: { retryAfter: 30 } }),
    );
  });

  it('[ADR-027] refuses a code without an HTTP status, a programming error', () => {
    const run = () => resultToHttp(err('SCORE_OUT_OF_RANGE'));

    expect(run).toThrow(Error);
    expect(run).not.toThrow(ApiError);
  });
});
