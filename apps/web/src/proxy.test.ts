import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { getRewrittenUrl } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { config, proxy } from './proxy';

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

  it('[D-45] runs on /api/* only, never on the cover relay route', () => {
    const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url });

    expect(matches('/api/health')).toBe(true);
    expect(matches('/api/internal/cleanup')).toBe(true);
    expect(matches('/img/md/sig/manga/file.jpg.256.jpg')).toBe(false);
    expect(matches('/')).toBe(false);
    expect(matches('/apix')).toBe(false);
  });
});
