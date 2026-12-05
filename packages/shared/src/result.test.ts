import { describe, expect, it } from 'vitest';

import { err, ok } from './result.js';
import type { Result } from './result.js';

describe('Result', () => {
  it('[ADR-027] err carries an error code and optional details', () => {
    expect(err('VALIDATION_FAILED', { paths: ['score'] })).toStrictEqual({
      ok: false,
      error: 'VALIDATION_FAILED',
      details: { paths: ['score'] },
    });
    expect(err('NOT_FOUND')).toStrictEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('[ADR-027] the union narrows on ok', () => {
    const results: Result<number>[] = [ok(1), err('NOT_FOUND')];
    const values = results.map((r) => (r.ok ? r.value : r.error));
    expect(values).toEqual([1, 'NOT_FOUND']);
  });
});
