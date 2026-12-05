// proxy.ts (Next.js 16, formerly middleware): rewrites `/api/*` to the API (ADR-004, D-02) with
// - `x-proxy-secret`, without which the API answers `403 ORIGIN_REJECTED` (NFR-SEC-07);
// - `x-client-ip`, the visitor IP read by ipAddress() of @vercel/functions (D-26, NFR-SEC-03).
//   A visitor's own `x-client-ip` is always removed;
// - `x-vercel-protection-bypass` on staging and previews (D-28).
// Path and query go to the API unchanged: its routes live under `/api` (specs 4.1).
// The cover relay route `/img/md/…` is outside the matcher (D-45).
import { ipAddress } from '@vercel/functions';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { serverEnv } from './config/env';

export const proxy = (request: NextRequest): NextResponse => {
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
  matcher: '/api/:path*',
};
