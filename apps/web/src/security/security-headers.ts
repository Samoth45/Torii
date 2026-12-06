// Security headers of pages and static files (NFR-SEC-06), set by `headers()` of next.config.ts.
// The CSP comes from proxy.ts (nonce per page view, D-49). /api/* responses carry the API's own.
import { commonSecurityHeaders } from '@torii/shared';

export const securityHeaderRules = () => [
  {
    source: '/((?!api/).*)',
    headers: Object.entries(commonSecurityHeaders).map(([key, value]) => ({ key, value })),
  },
];
