import { describe, expect, it } from 'vitest';

import { browserSentryOptions, isEuDsn, serverSentryOptions } from './sentry-options';

const dsn = 'https://public@o1.ingest.de.sentry.io/2';

describe('browser Sentry options', () => {
  it('[NFR-RGPD-07] no tracing, session, replay, feedback or tunnel in the browser', () => {
    const options = browserSentryOptions({ dsn, environment: 'staging' });
    const defaults = [
      'BrowserTracing',
      'BrowserSession',
      'CultureContext',
      'ConversationId',
      'Breadcrumbs',
      'GlobalHandlers',
    ].map((name) => ({ name, setupOnce: () => undefined }));
    const integrations =
      typeof options.integrations === 'function' ? options.integrations(defaults) : [];
    expect(integrations.map((i) => i.name)).toEqual(['Breadcrumbs', 'GlobalHandlers']);
    expect(options).not.toHaveProperty('tracesSampleRate');
    expect(options).not.toHaveProperty('tunnel');
    expect(options).not.toHaveProperty('replaysSessionSampleRate');
    expect(options.sendClientReports).toBe(false);
  });

  it('[NFR-RGPD-08] nothing personal is collected by the SDK', () => {
    expect(browserSentryOptions({ dsn, environment: undefined }).dataCollection).toEqual({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
      frameContextLines: 0,
    });
  });

  it('[ADR-024] only a DSN of the EU region turns Sentry on', () => {
    expect(isEuDsn(dsn)).toBe(true);
    expect(isEuDsn('https://public@o1.ingest.us.sentry.io/2')).toBe(false);
    expect(isEuDsn('https://public@o1.ingest.sentry.io/2')).toBe(false);
    expect(isEuDsn(undefined)).toBe(false);
  });

  it('[D-45] no Sentry trace headers on outgoing requests, the cover relay included', () => {
    // An empty list turns propagation off: the server SDK otherwise adds sentry-trace and baggage
    // to every outgoing call (effect checked with the real SDK in apps/api sentry.test.ts).
    expect(serverSentryOptions({ dsn, environment: 'staging' }).tracePropagationTargets).toEqual(
      [],
    );
    expect(browserSentryOptions({ dsn, environment: 'staging' }).tracePropagationTargets).toEqual(
      [],
    );
  });
});
