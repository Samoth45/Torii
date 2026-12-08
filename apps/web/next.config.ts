import { join } from 'node:path';

import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';
import createNextIntlPlugin from 'next-intl/plugin';

import { loadRootEnv } from './src/config/load-root-env';
import { securityHeaderRules } from './src/security/security-headers';

// next-intl without i18n routing (D-13): the language of a request is read by src/i18n/request.ts.
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // No Next.js image optimization (ADR-018): native <img>, MangaDex covers through the relay route (D-45).
  images: { unoptimized: true },
  // Sentry `environment` of the browser bundle (D-43), read at build time: the deploy action sets
  // APP_ENV for the build as well as at runtime. Not a secret.
  env: { NEXT_PUBLIC_APP_ENV: process.env['APP_ENV'] ?? 'dev' },
  // Security headers of pages and static files (NFR-SEC-06). The CSP comes from proxy.ts (D-49).
  headers: () => Promise.resolve(securityHeaderRules()),
};

// Sentry build (specs 7.6, D-43, V-05 § 8). Source maps are uploaded when SENTRY_AUTH_TOKEN,
// SENTRY_ORG and SENTRY_PROJECT are set (staging and production builds), then deleted from the
// build output: they are never served. No tunnel: it forwards the visitor IP.
const config = withSentryConfig(withNextIntl(nextConfig), {
  sentryUrl: 'https://de.sentry.io/',
  silent: process.env['CI'] === undefined,
  telemetry: false,
  widenClientFileUpload: true,
  sourcemaps: { deleteSourcemapsAfterUpload: true },
  // No tunnel (D-43). Left unset, `vercel build` still generates a `/sentry-tunnel` route that
  // forwards envelopes to Sentry. `false` is the only switch, despite its deprecation warning.
  tunnelRoute: false,
  // No `onRouterTransitionStart` export: it only feeds browser tracing.
  suppressOnRouterTransitionStartWarning: true,
});

// `next dev` only: the variables of the repo root `.env` (D-46). Builds read the environment alone
// (CI, Vercel, Playwright's web server).
export default (phase: string): NextConfig => {
  if (phase === PHASE_DEVELOPMENT_SERVER) loadRootEnv(join(process.cwd(), '..', '..', '.env'));
  return config;
};
