import config from '@torii/config/vitest';
import { defineConfig, mergeConfig } from 'vitest/config';

// The token scripts (T-201) are tested next to their code, outside src/.
export default mergeConfig(
  config,
  defineConfig({ test: { include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'] } }),
);
