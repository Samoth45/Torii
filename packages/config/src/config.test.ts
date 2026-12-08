import { describe, expect, it } from 'vitest';

import prettierConfig from '../prettier.js';

describe('config', () => {
  it('[NFR-MAINT-01] test runner works in config', () => {
    expect(prettierConfig.endOfLine).toBe('lf');
  });
});
