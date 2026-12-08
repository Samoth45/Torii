// proxy.ts (Next.js 16, formerly middleware): rewrites `/api/*` to the API (ADR-004, D-02) with
// - `x-proxy-secret`, without which the API answers `403 ORIGIN_REJECTED` (NFR-SEC-07);
// - `x-client-ip`, the visitor IP read by ipAddress() of @vercel/functions (D-26, NFR-SEC-03).
//   A visitor's own `x-client-ip` is always removed;
// - `x-vercel-protection-bypass` on staging and previews (D-28).
// Path and query go to the API unchanged: its routes live under `/api` (specs 4.1).
// On pages, it sets the Content-Security-Policy with a new nonce per view (NFR-SEC-06, D-49).
// The cover relay route `/img/md/…`, static files and prefetches are outside the matcher (D-45).
import { ipAddress } from '@vercel/functions';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { serverEnv } from './config/env';
import { contentSecurityPolicy, createNonce } from './security/content-security-policy';

/** Page: CSP on the response, and on the request so that Next.js puts the nonce on its scripts. */
const withContentSecurityPolicy = (request: NextRequest): NextResponse => {
  const csp = contentSecurityPolicy({
    nonce: createNonce(),
    sentryDsn: serverEnv().NEXT_PUBLIC_SENTRY_DSN,
    development: process.env.NODE_ENV === 'development',
  });
  const headers = new Headers(request.headers);
  headers.set('content-security-policy', csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('content-security-policy', csp);
  return response;
};

export const proxy = (request: NextRequest): NextResponse => {
  if (!request.nextUrl.pathname.startsWith('/api/')) return withContentSecurityPolicy(request);
  const env = serverEnv();
  const destination = new URL(
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
    env.API_ORIGIN,
  );

  const headers = new Headers(request.headers);
  headers.set('x-proxy-secret', env.PROXY_SECRET);
  headers.delete('x-client-ip');
  const ip = ipAddress(request);
  if (ip !== undefined) headers.set('x-client-ip', ip);
  headers.delete('x-vercel-protection-bypass');
  if (env.VERCEL_PROTECTION_BYPASS !== undefined) {
    headers.set('x-vercel-protection-bypass', env.VERCEL_PROTECTION_BYPASS);
  }

  return NextResponse.rewrite(destination, { request: { headers } });
};

export const config = {
  matcher: [
    '/api/:path*',
    {
      source: '/((?!api/|_next/static|_next/image|img/md/|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
