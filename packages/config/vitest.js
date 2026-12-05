// Shared Vitest config: unit tests next to the code (`src/**/*.test.ts`).
// Integration, e2e and story tests get their own configs in the tasks that add them.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    environment: 'node',
  },
});
