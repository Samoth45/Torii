// Shared Vitest config: unit tests next to the code (`src/**/*.test.ts`).
// Integration tests (`*.integration.test.ts`, Docker) run with ./vitest-integration.js (T-105).
// The JSON report (test-results/vitest.json, with test locations) feeds `pnpm traceability` (T-108).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    exclude: ['**/node_modules/**', '**/*.integration.test.ts'],
    environment: 'node',
    includeTaskLocation: true,
    reporters: ['default', ['json', { outputFile: 'test-results/vitest.json' }]],
  },
});
