import { describe, expect, it } from 'vitest';

import { packageName } from './index.js';

describe('jobs', () => {
  it('[NFR-MAINT-01] test runner works in jobs', () => {
    expect(packageName).toBe('@torii/jobs');
  });
});
