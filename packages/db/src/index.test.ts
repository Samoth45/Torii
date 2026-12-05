import { describe, expect, it } from 'vitest';

import { packageName } from './index.js';

describe('db', () => {
  it('[NFR-MAINT-01] test runner works in db', () => {
    expect(packageName).toBe('@torii/db');
  });
});
