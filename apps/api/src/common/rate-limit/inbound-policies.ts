// Inbound rate limits of specs 4.4 (NFR-SEC-03, ADR-009): sensitive routes only, never
// `GET /sync/pull` (D-18). The table is a provider: tests and later tasks can change the limits.
export type InboundPolicyName = 'syncPush' | 'recommendations' | 'importsResolve' | 'auth';

/**
 * Who shares a quota: the signed-in user, the user or else the hashed visitor IP, or the hashed IP.
 */
export type InboundKey = 'user' | 'userOrIp' | 'ip';

export interface InboundPolicy {
  readonly key: InboundKey;
  readonly limit: number;
  readonly windowSeconds: number;
}

export type InboundPolicies = Readonly<Record<InboundPolicyName, InboundPolicy>>;

export const INBOUND_POLICIES = Symbol('INBOUND_POLICIES');

export const DEFAULT_INBOUND_POLICIES: InboundPolicies = {
  syncPush: { key: 'user', limit: 60, windowSeconds: 60 },
  recommendations: { key: 'userOrIp', limit: 10, windowSeconds: 60 },
  importsResolve: { key: 'userOrIp', limit: 30, windowSeconds: 60 },
  auth: { key: 'ip', limit: 10, windowSeconds: 60 },
};
