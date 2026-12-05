import { describe, expect, it } from 'vitest';

import { checkFixturesMode } from './fixtures-mode.ts';

describe('CI fixtures mode guard', () => {
  it('[NFR-MAINT-02] CI refuses to run without fixtures mode', () => {
    expect(checkFixturesMode({ SOURCES_MODE: 'fixtures' })).toEqual({ ok: true });

    for (const env of [
      {},
      { SOURCES_MODE: '' },
      { SOURCES_MODE: 'live' },
      { SOURCES_MODE: 'Fixtures' },
    ]) {
      const result = checkFixturesMode(env);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.message).toContain('SOURCES_MODE');
    }
  });
});
