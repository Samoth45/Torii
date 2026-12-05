import { describe, expect, it } from 'vitest';

import { serverPreferencesSchema, localPreferencesSchema } from './preferences.js';
import { pushResponseSchema } from './sync.js';

const preferences = {
  country: 'FR',
  showErotica: false,
  locale: null,
  theme: 'dark',
  density: 'cards',
  fieldUpdatedAt: { country: 1, showErotica: 0, locale: 0, theme: 0, density: 0 },
  updatedAt: 1,
};

describe('sync messages', () => {
  it('[NFR-I18N-04] push results carry a stable error code, never a message', () => {
    const result = { number: 1, outcome: 'rejected', serverValue: 7 };
    expect(
      pushResponseSchema.safeParse({
        lastProcessed: 1,
        results: [{ ...result, code: 'SCORE_OUT_OF_RANGE' }],
      }).success,
    ).toBe(true);
    expect(
      pushResponseSchema.safeParse({
        lastProcessed: 1,
        results: [{ ...result, code: 'Score must be between 1 and 10' }],
      }).success,
    ).toBe(false);
  });

  it('[NFR-I18N-04] invalid preference fails with the PREFERENCE_INVALID code', () => {
    expect(localPreferencesSchema.safeParse({ key: 'me', ...preferences }).success).toBe(true);
    expect(serverPreferencesSchema.safeParse({ ...preferences, version: 3 }).success).toBe(true);
    for (const invalid of [
      { country: 'fr' },
      { locale: 'de' },
      { theme: 'blue' },
      { density: 'x' },
    ]) {
      const result = serverPreferencesSchema.safeParse({ ...preferences, ...invalid, version: 3 });
      expect(result.error?.issues.map((issue) => issue.message)).toEqual(['PREFERENCE_INVALID']);
    }
  });
});
