import { TOASTER_STYLE_HASHES } from '@torii/ui/csp';
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { getRewrittenUrl } from 'next/experimental/testing/server';
import { PERMISSIONS_POLICY } from '@torii/shared';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { config, proxy } from './proxy';
import { securityHeaderRules } from './security/security-headers';

const PROXY_SECRET = 'secret-proxy-0123456789abcdef0123456789';

beforeEach(() => {
  vi.stubEnv('APP_ENV', 'dev');
  vi.stubEnv('API_ORIGIN', 'http://localhost:4000');
  vi.stubEnv('PROXY_SECRET', PROXY_SECRET);
  vi.stubEnv('IMAGE_PROXY_SECRET', 'secret-image-0123456789abcdef0123456789');
  vi.stubEnv('MANGADEX_USER_AGENT', 'Torii-dev/0.1 (contact)');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const run = (path: string, headers: Record<string, string> = {}) => {
  const response = proxy(new NextRequest(`https://torii.example${path}`, { headers }));
  /** Headers of the request sent to the API: Next.js passes them as x-middleware-request-*. */
  const forwarded = (name: string) => response.headers.get(`x-middleware-request-${name}`);
  const overridden = (response.headers.get('x-middleware-override-headers') ?? '').split(',');
  return { response, forwarded, overridden };
};

describe('proxy.ts', () => {
  it('[D-02] rewrites /api/* to the API with the proxy secret, path and query unchanged', () => {
    const { response, forwarded } = run('/api/catalog/search?q=frieren&page=2');

    expect(getRewrittenUrl(response)).toBe(
      'http://localhost:4000/api/catalog/search?q=frieren&page=2',
    );
    expect(forwarded('x-proxy-secret')).toBe(PROXY_SECRET);
  });

  it('[NFR-SEC-03] forwards the visitor ip read by ipAddress and drops a forged one', () => {
    // On Vercel, x-real-ip is set by the platform: ipAddress() of @vercel/functions reads it.
    const behindVercel = run('/api/health', {
      'x-real-ip': '198.51.100.4',
      'x-client-ip': '10.0.0.1',
    });
    expect(behindVercel.forwarded('x-client-ip')).toBe('198.51.100.4');

    // Without an address from the platform, the visitor's own x-client-ip never reaches the API.
    const forged = run('/api/health', { 'x-client-ip': '10.0.0.1', 'x-proxy-secret': 'forged' });
    expect(forged.forwarded('x-client-ip')).toBeNull();
    expect(forged.overridden).not.toContain('x-client-ip');
    expect(forged.forwarded('x-proxy-secret')).toBe(PROXY_SECRET);
  });

  it('[D-28] sends the protection bypass token on staging only when configured', () => {
    expect(run('/api/health').forwarded('x-vercel-protection-bypass')).toBeNull();

    vi.stubEnv('APP_ENV', 'staging');
    vi.stubEnv('VERCEL_PROTECTION_BYPASS', 'bypass-token');
    expect(run('/api/health').forwarded('x-vercel-protection-bypass')).toBe('bypass-token');
  });

  it('[D-45] runs on /api/* and pages, never on the cover relay route or static files', () => {
    const matches = (url: string, headers?: Record<string, string>) =>
      unstable_doesMiddlewareMatch({ config, url, ...(headers ? { headers } : {}) });

    expect(matches('/api/health')).toBe(true);
    expect(matches('/api/internal/cleanup')).toBe(true);
    expect(matches('/')).toBe(true);
    expect(matches('/anime/12345')).toBe(true);
    expect(matches('/img/md/sig/manga/file.jpg.256.jpg')).toBe(false);
    expect(matches('/_next/static/chunks/main.js')).toBe(false);
    expect(matches('/favicon.ico')).toBe(false);
    // Prefetches of next/link carry no inline script: no nonce needed.
    expect(matches('/anime/12345', { 'next-router-prefetch': '1' })).toBe(false);
  });
});

/** Directives of a CSP, by name. */
const directives = (csp: string | null) =>
  new Map(
    (csp ?? '')
      .split(';')
      .map((part) => part.trim().split(/\s+/))
      .filter(([name]) => name)
      .map(([name = '', ...values]) => [name, values]),
  );

describe('page security headers', () => {
  it('[NFR-SEC-06] security headers are present', () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@o1.ingest.de.sentry.io/1');
    const { response, forwarded } = run('/anime/12345');

    // Not a rewrite: the page renders, with the CSP in the request so that Next.js adds the nonce.
    expect(getRewrittenUrl(response)).toBeNull();
    const csp = response.headers.get('content-security-policy');
    expect(forwarded('content-security-policy')).toBe(csp);
    const policy = directives(csp);
    const nonce = /'nonce-([A-Za-z0-9+/=]+)'/.exec(csp ?? '')?.[1];
    expect(nonce).toHaveLength(24);

    expect(policy.get('default-src')).toEqual(["'self'"]);
    expect(policy.get('script-src')).toEqual(["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"]);
    // Plus the fixed stylesheet Sonner inserts without a nonce, allowed by its hashes only (D-49).
    expect(policy.get('style-src')).toEqual([
      "'self'",
      `'nonce-${nonce}'`,
      ...TOASTER_STYLE_HASHES,
    ]);
    // MangaDex covers come from the relay route ('self'), never from uploads.mangadex.org (D-45).
    expect(policy.get('img-src')).toEqual([
      "'self'",
      'data:',
      'https://image.tmdb.org',
      'https://cdn.myanimelist.net',
      'https://cdn.anime-planet.com',
      'https://cdn.anisearch.com',
      'https://media.kitsu.app',
      'https://s4.anilist.co',
      'https://cdn.animenewsnetwork.com',
      'https://cdn.anidb.net',
      'https://simkl.in',
      'https://u.livechart.me',
    ]);
    // Sentry without tunnel: the EU ingestion host of the DSN only (D-43).
    expect(policy.get('connect-src')).toEqual(["'self'", 'https://o1.ingest.de.sentry.io']);
    expect(policy.get('object-src')).toEqual(["'none'"]);
    expect(policy.get('base-uri')).toEqual(["'self'"]);
    expect(policy.get('form-action')).toEqual(["'self'"]);
    expect(policy.get('frame-ancestors')).toEqual(["'none'"]);
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toContain('mangadex');
  });

  it('[NFR-SEC-06] each page view gets a new nonce', () => {
    const nonceOf = () =>
      /'nonce-([^']+)'/.exec(run('/').response.headers.get('content-security-policy') ?? '')?.[1];
    expect(nonceOf()).not.toBe(nonceOf());
  });

  it('[NFR-SEC-06] without Sentry, scripts can only reach the app', () => {
    const csp = directives(run('/').response.headers.get('content-security-policy'));
    expect(csp.get('connect-src')).toEqual(["'self'"]);
  });

  it('[NFR-SEC-06] pages and static files get the common security headers', () => {
    expect(securityHeaderRules()).toEqual([
      {
        source: '/((?!api/).*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: PERMISSIONS_POLICY },
        ],
      },
    ]);
  });
});
