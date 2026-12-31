import { describe, expect, it } from 'vitest';

import { errorCodes, errorCodeSchema } from './errors.js';

// Fixed copy of specs/tech/04-api.md §4.2. Append-only, like the codes: a new code adds a line here,
// an existing line is never edited or removed (NFR-MAINT-05). Not a Vitest snapshot on purpose:
// `vitest -u` would accept a deleted code without anyone noticing.
const STABLE_CODES = {
  AUTH_REQUIRED: { httpStatus: 401, perOperation: false, redirect: false },
  ORIGIN_REJECTED: { httpStatus: 403, perOperation: false, redirect: false },
  FORBIDDEN: { httpStatus: 403, perOperation: false, redirect: false },
  VALIDATION_FAILED: { httpStatus: 400, perOperation: false, redirect: false },
  CONFIRMATION_REQUIRED: { httpStatus: 400, perOperation: false, redirect: false },
  NOT_FOUND: { httpStatus: 404, perOperation: false, redirect: false },
  WORK_NOT_FOUND: { httpStatus: 404, perOperation: true, redirect: false },
  SCORE_OUT_OF_RANGE: { httpStatus: null, perOperation: true, redirect: false },
  PROGRESS_INVALID: { httpStatus: null, perOperation: true, redirect: false },
  STATUS_INVALID: { httpStatus: null, perOperation: true, redirect: false },
  DATES_INCONSISTENT: { httpStatus: null, perOperation: true, redirect: false },
  COMMENT_TOO_LONG: { httpStatus: null, perOperation: true, redirect: false },
  PREFERENCE_INVALID: { httpStatus: null, perOperation: true, redirect: false },
  BATCH_TOO_LARGE: { httpStatus: 413, perOperation: false, redirect: false },
  RATE_LIMITED: { httpStatus: 429, perOperation: false, redirect: false },
  SYNC_RESYNC_REQUIRED: { httpStatus: 410, perOperation: false, redirect: false },
  SOURCE_UNAVAILABLE: { httpStatus: 503, perOperation: true, redirect: false },
  OAUTH_STATE_INVALID: { httpStatus: null, perOperation: false, redirect: true },
  OAUTH_FAILED: { httpStatus: null, perOperation: false, redirect: true },
  INTERNAL_ERROR: { httpStatus: 500, perOperation: false, redirect: false },
  AUTHOR_NOT_FOUND: { httpStatus: 404, perOperation: false, redirect: false },
  STUDIO_NOT_FOUND: { httpStatus: 404, perOperation: false, redirect: false },
} as const;

describe('error codes', () => {
  it('[NFR-MAINT-05] error codes are stable', () => {
    for (const [code, definition] of Object.entries(STABLE_CODES)) {
      expect(errorCodes, code).toHaveProperty(code);
      expect(errorCodes[code as keyof typeof errorCodes], code).toEqual(definition);
    }
  });

  it('[NFR-MAINT-05] error codes are upper snake case and parsed by the shared schema', () => {
    for (const code of Object.keys(errorCodes)) {
      expect(code).toMatch(/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/);
      expect(errorCodeSchema.parse(code)).toBe(code);
    }
    expect(errorCodeSchema.safeParse('NOT_A_CODE').success).toBe(false);
  });

  it('[NFR-I18N-04] error code definitions carry no message text', () => {
    for (const definition of Object.values(errorCodes)) {
      expect(Object.keys(definition).sort()).toEqual(['httpStatus', 'perOperation', 'redirect']);
      for (const value of Object.values(definition)) {
        expect(typeof value === 'string').toBe(false);
      }
    }
  });
});
