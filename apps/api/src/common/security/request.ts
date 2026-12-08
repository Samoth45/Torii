// What the guards read from an Express request, and the constant-time secret comparison.
import { createHash, timingSafeEqual } from 'node:crypto';

export interface GuardedRequest {
  headers: Record<string, string | string[] | undefined>;
  method?: string;
  path?: string;
  /** Declared route, set by the router before the guards run. */
  route?: { path?: string };
}

/** Value of a header sent once; a repeated header counts as absent. */
export const singleHeader = (request: GuardedRequest, name: string): string | undefined => {
  const value = request.headers[name];
  return typeof value === 'string' ? value : undefined;
};

const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

/** Compares fixed-length digests: the time depends neither on the length nor on the content. */
export const secretMatches = (received: string | undefined, expected: string): boolean =>
  received !== undefined && timingSafeEqual(digest(received), digest(expected));

/**
 * `/api/internal/*` (D-02). Reads the declared route: Express matches paths regardless of case,
 * so `/api/INTERNAL/…` reaches the same handler and must be recognised too.
 */
export const isInternalRoute = (request: GuardedRequest): boolean => {
  const path = (request.route?.path ?? request.path ?? '').toLowerCase();
  return path === '/api/internal' || path.startsWith('/api/internal/');
};
