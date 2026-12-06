// Security headers common to the front and the API (specs 4.1, NFR-SEC-06). Each app adds its own
// Content-Security-Policy: the pages' one (apps/web, nonce per request) and the API's one (JSON only).

/** Powerful browser features, all denied: the app uses none (no geolocation either, DISPO-02). */
export const PERMISSIONS_POLICY = [
  'accelerometer=()',
  'autoplay=()',
  'browsing-topics=()',
  'camera=()',
  'display-capture=()',
  'geolocation=()',
  'gyroscope=()',
  'magnetometer=()',
  'microphone=()',
  'midi=()',
  'payment=()',
  'usb=()',
].join(', ');

export const REFERRER_POLICY = 'strict-origin-when-cross-origin';

/** Headers sent on every response of both apps, except the CSP. */
export const commonSecurityHeaders: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': REFERRER_POLICY,
  'Permissions-Policy': PERMISSIONS_POLICY,
};
