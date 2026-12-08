// Sentry options of the front (specs 7.6, D-43, V-05 § 3 and § 8). Errors only: no tracing, no
// session, no Replay, no Feedback, no tunnel. Nothing is written to browser storage (H-09).
import type { BrowserOptions, NodeOptions } from '@sentry/nextjs';

type DataCollection = NonNullable<BrowserOptions['dataCollection']>;

import { scrubBreadcrumb, scrubEvent } from './sentry-scrub';

/** Only the EU ingestion domain (ADR-024): any other DSN leaves Sentry off. */
export const isEuDsn = (dsn: string | undefined): dsn is string =>
  dsn !== undefined && /^https:\/\/[^@/]+@[a-z0-9.-]+\.ingest\.de\.sentry\.io\/\d+$/.test(dsn);

/** Nothing personal collected; each field defaults to "collect" in v11. */
const dataCollection: DataCollection = {
  userInfo: false, // no user.* and infer_ip "never": Sentry does not derive the IP
  cookies: false,
  httpHeaders: false, // otherwise User-Agent and Referer are added
  httpBodies: [],
  urlQueryParams: false,
  stackFrameVariables: false,
  frameContextLines: 0,
};

/**
 * Browser defaults removed: BrowserTracing (added by @sentry/nextjs), BrowserSession (release health,
 * one request per page view), CultureContext (locale and time zone), ConversationId.
 */
const REMOVED_BROWSER_INTEGRATIONS = new Set([
  'BrowserTracing',
  'BrowserSession',
  'CultureContext',
  'ConversationId',
]);

/** Server defaults removed: console output, local variables and source lines. */
const REMOVED_SERVER_INTEGRATIONS = new Set([
  'Console',
  'LocalVariables',
  'LocalVariablesAsync',
  'ContextLines',
  'ConversationId',
  'ProcessSession',
]);

interface SentryEnvironment {
  readonly dsn: string;
  readonly environment: string | undefined;
}

export const browserSentryOptions = ({ dsn, environment }: SentryEnvironment): BrowserOptions => ({
  dsn,
  ...(environment === undefined ? {} : { environment }),
  dataCollection,
  integrations: (defaults) => defaults.filter((i) => !REMOVED_BROWSER_INTEGRATIONS.has(i.name)),
  // No replayIntegration, no feedbackIntegration, no tracesSampleRate.
  // No `sentry-trace` or `baggage` on outgoing requests: by default the server SDK adds them to every
  // call, the cover relay's to MangaDex included (D-45: User-Agent only), and baggage holds the
  // organisation id, the public key and the release. Same in the browser, for its calls to /api.
  tracePropagationTargets: [],
  sendClientReports: false,
  maxBreadcrumbs: 20,
  beforeBreadcrumb: scrubBreadcrumb,
  beforeSend: scrubEvent,
});

export const serverSentryOptions = ({ dsn, environment }: SentryEnvironment): NodeOptions => ({
  dsn,
  ...(environment === undefined ? {} : { environment }),
  dataCollection,
  integrations: (defaults) => defaults.filter((i) => !REMOVED_SERVER_INTEGRATIONS.has(i.name)),
  // No `sentry-trace` or `baggage` on outgoing requests: by default the server SDK adds them to every
  // call, the cover relay's to MangaDex included (D-45: User-Agent only), and baggage holds the
  // organisation id, the public key and the release. Same in the browser, for its calls to /api.
  tracePropagationTargets: [],
  sendClientReports: false,
  maxBreadcrumbs: 20,
  beforeBreadcrumb: scrubBreadcrumb,
  beforeSend: scrubEvent,
});
