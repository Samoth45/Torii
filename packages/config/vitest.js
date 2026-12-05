// Shared Vitest config: unit tests next to the code (`src/**/*.test.ts`).
// Integration tests (`*.integration.test.ts`, Docker) run with ./vitest-integration.js (T-105).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    exclude: ['**/node_modules/**', '**/*.integration.test.ts'],
    environment: 'node',
  },
});
