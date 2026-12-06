import type { ErrorEvent } from '@sentry/nextjs';
import { describe, expect, it } from 'vitest';

import { scrubBreadcrumb, scrubEvent, toRouteTemplate } from './sentry-scrub';

/** What the SDK sends by default (V-05 § 2): every personal field it may carry. */
const defaultEvent = (): ErrorEvent => ({
  type: undefined,
  event_id: 'a1b2c3',
  transaction: '/works/12345',
  message: 'Failed to load https://torii.app/works/12345?token=page-secret for jane@example.com',
  user: { ip_address: '{{auto}}', email: 'jane@example.com', id: 'u-1' },
  request: {
    url: 'https://torii.app/works/12345?ref=fake-ref&token=page-secret#section',
    headers: { 'User-Agent': 'Mozilla/5.0 PersonalBrowser', Referer: 'https://torii.app/me' },
    cookies: { session: 'secret-session-cookie' },
    query_string: 'ref=fake-ref&token=page-secret',
    data: '{"entries":["Berserk"]}',
  },
  extra: { list: ['Berserk', 'Monster'] },
  exception: {
    values: [
      {
        type: 'Error',
        value: 'Fetch /api/users/42/lists?email=jane@example.com failed from 203.0.113.7',
        stacktrace: {
          frames: [
            {
              filename: 'https://torii.app/_next/static/chunks/app.js?token=page-secret',
              abs_path: 'https://torii.app/_next/static/chunks/app.js?token=page-secret',
              lineno: 1,
            },
          ],
        },
      },
    ],
  },
  breadcrumbs: [
    { category: 'console', message: 'list: Berserk, Monster' },
    { category: 'ui.click', message: 'input#email[value="jane@example.com"]' },
    {
      category: 'fetch',
      data: {
        method: 'GET',
        status_code: 500,
        url: '/api/users/42/lists?email=jane@example.com',
        __span: 'x',
      },
    },
    {
      category: 'navigation',
      data: { from: '/works/12345?token=page-secret', to: '/search?q=jane%40example.com' },
    },
  ],
});

const personalData =
  /jane|example\.com|203\.0\.113|secret|PersonalBrowser|Berserk|Monster|fake-ref|12345|\/42|ip_address|\{\{auto\}\}/;

describe('browser Sentry scrubbing', () => {
  it('[NFR-RGPD-08] error reports contain no personal data', () => {
    const event = scrubEvent(defaultEvent());

    expect(JSON.stringify(event)).not.toMatch(personalData);
    expect(event.user).toBeUndefined();
    expect(event.extra).toBeUndefined();
    expect(event.request).toEqual({ url: '/works/[id]' });
    expect(event.transaction).toBe('/works/[id]');
    expect(event.exception?.values?.[0]?.value).toBe(
      'Fetch /api/users/[id]/lists failed from [ip]',
    );
    expect(event.exception?.values?.[0]?.stacktrace?.frames?.[0]?.filename).toBe(
      'https://torii.app/_next/static/chunks/app.js',
    );
    expect(event.breadcrumbs).toEqual([
      {
        category: 'fetch',
        data: { method: 'GET', status_code: 500, url: '/api/users/[id]/lists' },
      },
      { category: 'navigation', data: { from: '/works/[id]', to: '/search' } },
    ]);
  });

  it('[NFR-RGPD-08] console and DOM breadcrumbs are dropped before they are stored', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'x' })).toBeNull();
    expect(scrubBreadcrumb({ category: 'ui.input', message: 'x' })).toBeNull();
  });

  it('[NFR-RGPD-08] a route template has no origin, query, fragment or identifier', () => {
    expect(
      toRouteTemplate('https://torii.app/works/0f6e1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b?x=1#y'),
    ).toBe('/works/[id]');
    expect(toRouteTemplate('https://torii.app')).toBe('/');
  });
});
