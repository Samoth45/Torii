// Sentry of the API (ADR-024, D-43, D-48, specs 7.6 for the browser counterpart). Same privacy
// settings as the front: `dataCollection` collects nothing personal, `beforeSend` and
// `beforeBreadcrumb` keep only route templates. Request bodies are never sent (httpBodies: [],
// NoBodyLogging). Errors only: no `tracesSampleRate`, no profiling, no session.
import * as Sentry from '@sentry/nestjs';
import type { Breadcrumb, ErrorEvent, NodeOptions } from '@sentry/nestjs';
import { redactIdSegments, scrubText, scrubUrl } from '@torii/shared';

import type { AppConfig } from '../config/env.js';

type SentryConfig = Pick<AppConfig, 'APP_ENV' | 'SENTRY_DSN'>;

/**
 * Default integrations removed: console output, local variables and source lines may hold
 * personal data; process sessions are not used. `Http` is added back without request sessions.
 */
const REMOVED_INTEGRATIONS = new Set([
  'Console',
  'LocalVariables',
  'LocalVariablesAsync',
  'ContextLines',
  'ConversationId',
  'ProcessSession',
  'Http',
]);

export const scrubServerBreadcrumb = (crumb: Breadcrumb): Breadcrumb | null => {
  if (crumb.category === 'console') return null;
  if (crumb.category === 'http' || crumb.category === 'fetch') {
    const data: Readonly<Record<string, unknown>> = crumb.data ?? {};
    const url = typeof data['url'] === 'string' ? scrubUrl(data['url']) : undefined;
    return {
      ...crumb,
      data: { method: data['method'], status_code: data['status_code'], url },
    };
  }
  return crumb.message === undefined ? crumb : { ...crumb, message: scrubText(crumb.message) };
};

export const scrubServerEvent = (event: ErrorEvent): ErrorEvent => {
  const scrubbed: ErrorEvent = { ...event };
  // The route template is the transaction (set by ErrorReporter); the request keeps its method.
  scrubbed.request = event.request?.method === undefined ? {} : { method: event.request.method };
  delete scrubbed.user;
  delete scrubbed.extra;
  if (scrubbed.transaction !== undefined) {
    scrubbed.transaction = redactIdSegments(scrubbed.transaction.replace(/[?#].*$/, ''));
  }
  if (scrubbed.message !== undefined) scrubbed.message = scrubText(scrubbed.message);
  if (event.exception?.values !== undefined) {
    scrubbed.exception = {
      values: event.exception.values.map((value) =>
        value.value === undefined ? value : { ...value, value: scrubText(value.value) },
      ),
    };
  }
  if (event.breadcrumbs !== undefined) {
    scrubbed.breadcrumbs = event.breadcrumbs
      .map(scrubServerBreadcrumb)
      .filter((crumb): crumb is Breadcrumb => crumb !== null);
  }
  return scrubbed;
};

export const sentryOptions = (config: SentryConfig): NodeOptions => ({
  dsn: config.SENTRY_DSN,
  environment: config.APP_ENV,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    stackFrameVariables: false,
    frameContextLines: 0,
  },
  integrations: (defaults) => [
    ...defaults.filter((i) => !REMOVED_INTEGRATIONS.has(i.name)),
    Sentry.httpIntegration({ sessions: false, ignoreRequestBody: () => true }),
  ],
  // No `sentry-trace` or `baggage` on outgoing requests (sources, Upstash): by default the server SDK
  // adds them to every call, and baggage holds the organisation id, the public key and the release.
  tracePropagationTargets: [],
  sendClientReports: false,
  maxBreadcrumbs: 20,
  beforeBreadcrumb: scrubServerBreadcrumb,
  beforeSend: scrubServerEvent,
});

/** No DSN (dev, CI): Sentry stays off and nothing leaves the process. */
export const initSentry = (config: SentryConfig): void => {
  if (config.SENTRY_DSN === undefined) return;
  Sentry.init(sentryOptions(config));
};
