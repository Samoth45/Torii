// End-to-end tests (Playwright, first used by T-110): `pnpm --filter @torii/web test:e2e`.
// The app is built with a fake EU DSN, so the Sentry SDK runs as in production; each test
// intercepts the ingestion requests (`page.route`): nothing reaches Sentry. The JSON report
// (test-results/playwright.json) feeds `pnpm traceability`. The pages read a fake API (T-309):
// see e2e/fixtures/README.md.
import { defineConfig, devices } from '@playwright/test';

/** Fake DSN of the EU region: same code path as production, requests intercepted by the tests. */
const E2E_SENTRY_DSN = 'https://public@o1.ingest.de.sentry.io/1';
const PORT = 3100;
const PROXY_SECRET = 'e2e-proxy-secret-0123456789abcdef012345';
/** Fake API of the work pages (e2e/fake-api, T-309): recorded-shape answers, fixed latency. */
const FAKE_API_PORT = 4000;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  // Artifacts in a subfolder: test-results/*.json holds the reports read by `pnpm traceability`.
  outputDir: 'test-results/e2e',
  forbidOnly: process.env['CI'] !== undefined,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/playwright.json' }]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'off' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/fake-api/server.ts',
      url: `http://127.0.0.1:${String(FAKE_API_PORT)}/api/health`,
      // Playwright takes a 403 as ready: `/api/health` without the secret is refused.
      timeout: 30_000,
      reuseExistingServer: false,
      env: { PROXY_SECRET, FAKE_API_PORT: String(FAKE_API_PORT) },
    },
    {
      command: `next build && next start --port ${PORT}`,
      url: `http://127.0.0.1:${PORT}`,
      timeout: 240_000,
      reuseExistingServer: false,
      env: {
        APP_ENV: 'ci',
        API_ORIGIN: `http://127.0.0.1:${String(FAKE_API_PORT)}`,
        PROXY_SECRET,
        IMAGE_PROXY_SECRET: 'e2e-image-secret-0123456789abcdef012345',
        NEXT_PUBLIC_SENTRY_DSN: E2E_SENTRY_DSN,
      },
    },
  ],
});
