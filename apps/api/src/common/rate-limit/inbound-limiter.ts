// Port of the inbound rate limit (specs 4.4): one check per request of a limited route.
import type { InboundPolicyName } from './inbound-policies.js';

export type InboundDecision =
  { readonly allowed: true } | { readonly allowed: false; readonly retryAfterSeconds: number };

export interface InboundLimiter {
  /** Never throws: Redis down or quota exhausted allows the request (degraded mode, NFR-RES-01). */
  check(policy: InboundPolicyName, identifier: string): Promise<InboundDecision>;
}

export const INBOUND_LIMITER = Symbol('INBOUND_LIMITER');
