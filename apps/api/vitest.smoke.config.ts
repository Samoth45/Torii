// Smoke tests after deploy-staging.yml (T-109): real HTTP calls to the fixed staging domain.
// Never in `pnpm test` nor in `pnpm test:integration`, and no JSON report: the tests run outside
// ci.yml are declared in specs/review-requirements.json (specs 10).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/smoke/**/*.smoke.test.ts'],
    environment: 'node',
    testTimeout: 30_000,
  },
});
