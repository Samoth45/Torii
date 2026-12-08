// Two projects: `unit` (Node, `pnpm test`) and `storybook` (each story rendered in Chromium with its
// `play` function and axe, `pnpm test-storybook`, specs 7.5, V-10).
// Built from the shared config without `include` and `reporters`: mergeConfig would concatenate
// them, and the storybook project must neither inherit the unit pattern nor overwrite vitest.json.
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import shared from '@torii/config/vitest';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

const { include: _include, reporters: _reporters, ...sharedTest } = shared.test ?? {};

export default defineConfig(({ mode }) => ({
  ...shared,
  test: {
    ...sharedTest,
    // `--mode storybook` (pnpm test-storybook) writes its own report, read by pnpm traceability.
    reporters: [
      'default',
      [
        'json',
        {
          outputFile:
            mode === 'storybook'
              ? 'test-results/vitest-storybook.json'
              : 'test-results/vitest.json',
        },
      ],
    ],
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          // The token and story scripts (T-201, T-202) are tested next to their code, outside src/.
          include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
        },
      },
      {
        extends: true,
        // Stories come from .storybook/main.ts.
        plugins: [storybookTest()],
        test: {
          name: 'storybook',
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
}));
