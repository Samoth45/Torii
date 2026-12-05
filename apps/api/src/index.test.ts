import { describe, expect, it } from 'vitest';

import { packageName } from './index.js';

describe('api', () => {
  it('[NFR-MAINT-01] test runner works in api', () => {
    expect(packageName).toBe('@torii/api');
  });
});
