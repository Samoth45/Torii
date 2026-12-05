import { describe, expect, it } from 'vitest';

import { packageName } from './index.js';

describe('domain', () => {
  it('[NFR-MAINT-01] test runner works in domain', () => {
    expect(packageName).toBe('@torii/domain');
  });
});
