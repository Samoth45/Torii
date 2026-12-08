// Content-Security-Policy of the pages (specs 4.1, 7.6, NFR-SEC-06, D-49), set by proxy.ts with a
// new nonce per page view. Next.js reads it from the request and puts the nonce on its own inline
// scripts; 'strict-dynamic' lets them load the app's chunks.

import { TOASTER_STYLE_HASHES } from '@torii/ui/csp';

/**
 * Image hosts besides 'self' (specs 7.6): TMDB and the 9 CDNs of the anime dataset (V-01). MangaDex
 * covers come through the relay route (D-45), hence 'self': never uploads.mangadex.org.
 */
export const IMAGE_HOSTS = [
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
] as const;

/** 128 random bits, base64 (24 characters). */
export const createNonce = (): string =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));

/** `https://<host>` of a Sentry DSN, the browser's only destination outside the app (D-43). */
const sentryIngestOrigin = (dsn: string | undefined): string[] => {
  if (dsn === undefined) return [];
  try {
    return [new URL(dsn).origin];
  } catch {
    return [];
  }
};

export const contentSecurityPolicy = ({
  nonce,
  sentryDsn,
  development,
}: {
  readonly nonce: string;
  readonly sentryDsn: string | undefined;
  /** `next dev`: React needs eval for its debugging, and dev styles are injected without nonce. */
  readonly development: boolean;
}): string =>
  Object.entries({
    'default-src': ["'self'"],
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(development ? ["'unsafe-eval'"] : []),
    ],
    // In production, the stylesheet Sonner (toasts) inserts without a nonce is allowed by its hashes
    // only (@torii/ui/csp). Hashes would turn 'unsafe-inline' off in development.
    'style-src': [
      "'self'",
      ...(development ? ["'unsafe-inline'"] : [`'nonce-${nonce}'`, ...TOASTER_STYLE_HASHES]),
    ],
    // `style="…"` attributes rendered on the server (positioned popovers, progress bars): they cannot
    // carry a nonce and run no script.
    'style-src-attr': ["'unsafe-inline'"],
    'img-src': ["'self'", 'data:', ...IMAGE_HOSTS],
    'font-src': ["'self'"],
    'connect-src': ["'self'", ...sentryIngestOrigin(sentryDsn)],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  })
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
