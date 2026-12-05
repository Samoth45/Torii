import { describe, expect, it } from 'vitest';

import { packageName } from './index.js';

describe('shared', () => {
  it('[NFR-MAINT-01] test runner works in shared', () => {
    expect(packageName).toBe('@torii/shared');
  });
});
