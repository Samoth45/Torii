import { describe, expect, it } from 'vitest';

import { packageName } from './index.js';

describe('web', () => {
  it('[NFR-MAINT-01] test runner works in web', () => {
    expect(packageName).toBe('@torii/web');
  });
});
