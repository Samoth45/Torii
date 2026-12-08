// Security headers of every API response (specs 4.1, NFR-SEC-06), errors and 404 included: set
// before routing. The API only serves JSON: its CSP allows nothing to load, run or frame it.
import { commonSecurityHeaders } from '@torii/shared';

export const API_CONTENT_SECURITY_POLICY =
  "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

interface HeaderResponse {
  setHeader(name: string, value: string): unknown;
}

export const securityHeadersMiddleware = (
  _request: unknown,
  response: HeaderResponse,
  next: () => void,
): void => {
  response.setHeader('Content-Security-Policy', API_CONTENT_SECURITY_POLICY);
  for (const [name, value] of Object.entries(commonSecurityHeaders))
    response.setHeader(name, value);
  next();
};
