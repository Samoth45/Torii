import { describe, expect, it } from 'vitest';

import { packageName } from './index.js';

describe('ui', () => {
  it('[NFR-MAINT-01] test runner works in ui', () => {
    expect(packageName).toBe('@torii/ui');
  });
});
