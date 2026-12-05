// Integration tests (T-105): `*.integration.test.ts`, with real Postgres and Redis containers
// started by Testcontainers. Needs Docker: run with `pnpm test:integration`, not in `pnpm check`.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.integration.test.ts', 'test/**/*.integration.test.ts'],
    environment: 'node',
    // Pulling and starting the images takes time on a cold machine.
    testTimeout: 60_000,
    hookTimeout: 300_000,
  },
});
