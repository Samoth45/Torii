import { describe, expect, it } from 'vitest';

import { err, ok } from './index.js';

describe('shared', () => {
  it('[NFR-MAINT-01] test runner works in shared', () => {
    expect(ok(1)).toEqual({ ok: true, value: 1 });
    expect(err('NOT_FOUND')).toEqual({ ok: false, error: 'NOT_FOUND' });
  });
});
