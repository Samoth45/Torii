// V-05: candidate Sentry browser configuration (privacy-first) and the SDK-default baseline.
// Not production code: T-110 / T-112 will port this to @sentry/nextjs.
import * as Sentry from '@sentry/browser';

// Route templates the app knows about. In Next.js the route template comes from the router;
// here a small table stands in for it.
const ROUTE_TEMPLATES = [
  [/^\/api\/users\/[^/]+\/lists$/, '/api/users/[userId]/lists'],
  [/^\/works\/[^/]+$/, '/works/[workId]'],
];

/** Keeps the route template of a URL: no origin details beyond the path, no query, no fragment, no ids. */
export function toRouteTemplate(rawUrl) {
  if (!rawUrl) return rawUrl;
  let path;
  try {
    path = new URL(rawUrl, 'http://placeholder.invalid').pathname;
  } catch {
    return '[unparsable-url]';
  }
  for (const [pattern, template] of ROUTE_TEMPLATES) if (pattern.test(path)) return template;
  // Unknown route: replace every segment that looks like an id (digits, uuid, long token).
  return path.replace(/\/(?:\d+|[0-9a-f-]{16,}|[A-Za-z0-9_-]{24,})(?=\/|$)/gi, '/[id]');
}

/** Replaces every absolute or relative URL found in a free text (error messages, stack-less values). */
function scrubUrlsInText(text) {
  if (typeof text !== 'string') return text;
  return text
    .replace(/\b(?:https?:\/\/[^\s'"()<>]+|\/[A-Za-z0-9_\-./]*\?[^\s'"()<>]*)/g, (m) => toRouteTemplate(m))
    .replace(/[^\s@'"<>()]+@[^\s@'"<>()]+\.[A-Za-z]{2,}/g, '[email]');
}

function scrubEvent(event) {
  // Request context (httpContextIntegration): keep only the route template of the page.
  if (event.request) {
    event.request = { url: toRouteTemplate(event.request.url) };
  }
  // Never send any user field (the API sets none; defensive).
  delete event.user;
  // Exception messages may embed URLs (e.g. "Failed to fetch (host)").
  for (const ex of event.exception?.values ?? []) {
    ex.value = scrubUrlsInText(ex.value);
    for (const frame of ex.stacktrace?.frames ?? []) {
      // Stack frames point to our own JS bundles: keep the path, drop any query string.
      if (frame.filename) frame.filename = frame.filename.replace(/[?#].*$/, '');
      if (frame.abs_path) frame.abs_path = frame.abs_path.replace(/[?#].*$/, '');
    }
  }
  if (event.message) event.message = scrubUrlsInText(event.message);
  if (event.transaction) event.transaction = toRouteTemplate(event.transaction);
  // Breadcrumbs are filtered by beforeBreadcrumb; re-check here in case another path adds some.
  event.breadcrumbs = (event.breadcrumbs ?? []).map(scrubBreadcrumb).filter(Boolean);
  return event;
}

function scrubBreadcrumb(crumb) {
  // Console messages can contain anything (list contents, tokens): drop them.
  if (crumb.category === 'console') return null;
  // DOM breadcrumbs carry CSS selectors and, for inputs, may carry text: drop them.
  if (crumb.category?.startsWith('ui.')) return null;
  if (crumb.category === 'fetch' || crumb.category === 'xhr') {
    const { method, status_code } = crumb.data ?? {};
    return { ...crumb, data: { method, status_code, url: toRouteTemplate(crumb.data?.url) } };
  }
  if (crumb.category === 'navigation') {
    return { ...crumb, data: { from: toRouteTemplate(crumb.data?.from), to: toRouteTemplate(crumb.data?.to) } };
  }
  if (crumb.message) crumb.message = scrubUrlsInText(crumb.message);
  return crumb;
}

/** Privacy-first configuration proposed for the front (specs 7.6). */
export function privacyOptions(dsn, { keepSessions = false } = {}) {
  const removed = keepSessions ? ['CultureContext', 'ConversationId'] : ['BrowserSession', 'CultureContext', 'ConversationId'];
  return {
    dsn,
    // v11: `dataCollection` replaces `sendDefaultPii`. Every field defaults to "collect".
    dataCollection: {
      userInfo: false, // no user.* auto-fill and infer_ip "never": the server must not derive the IP
      cookies: false,
      httpHeaders: false, // the browser SDK would add the User-Agent and Referer request headers
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
      frameContextLines: 0,
    },
    // No tracing, no Replay, no session (release health) in the browser.
    tracesSampleRate: undefined,
    integrations: (defaults) =>
      defaults.filter((i) => !removed.includes(i.name)),
    // Errors only; client reports are aggregate counters (no ids) but are not needed.
    sendClientReports: false,
    sampleRate: 1.0,
    maxBreadcrumbs: 20,
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
    beforeSend: (event) => scrubEvent(event),
    beforeSendTransaction: () => null, // defensive: no transaction must leave the browser
  };
}

/** SDK defaults (baseline to see what Sentry does out of the box). */
export function defaultOptions(dsn) {
  return { dsn };
}

export function initSentry(variant, dsn, release) {
  const options =
    variant === 'privacy'
      ? privacyOptions(dsn)
      : variant === 'privacy-sessions'
        ? privacyOptions(dsn, { keepSessions: true })
        : defaultOptions(dsn);
  Sentry.init({ ...options, release, environment: 'v05-check' });
  return Sentry;
}
