// Inbound limiter on Upstash (specs 4.4, D-44): sliding window, `analytics: false`. The limiters
// are created once per instance, so the ephemeral cache of refusals answers repeated refusals
// without a Redis command. A Redis error or timeout allows the request and is reported.
import { Ratelimit } from '@upstash/ratelimit';
import type { Redis } from '@upstash/redis';

import type { ErrorReporter } from '../observability/error-reporter.js';
import type { InboundDecision, InboundLimiter } from './inbound-limiter.js';
import type { InboundPolicies, InboundPolicyName } from './inbound-policies.js';

/** Beyond this, the request goes on without limit rather than waiting for Redis. */
const REDIS_TIMEOUT_MS = 1_000;

export class RedisInboundLimiter implements InboundLimiter {
  private readonly limiters: ReadonlyMap<InboundPolicyName, Ratelimit>;

  constructor(
    redis: Redis,
    redisPrefix: string,
    policies: InboundPolicies,
    private readonly reporter: ErrorReporter,
  ) {
    this.limiters = new Map(
      (Object.keys(policies) as InboundPolicyName[]).map((name) => {
        const { limit, windowSeconds } = policies[name];
        const limiter = new Ratelimit({
          redis,
          limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
          prefix: `${redisPrefix}:ratelimit:${name}`,
          analytics: false,
          timeout: REDIS_TIMEOUT_MS,
        });
        return [name, limiter] as const;
      }),
    );
  }

  async check(policy: InboundPolicyName, identifier: string): Promise<InboundDecision> {
    const limiter = this.limiters.get(policy);
    if (limiter === undefined) throw new Error(`Unknown rate limit policy: ${policy}`);
    try {
      const response = await limiter.limit(identifier);
      if (response.reason === 'timeout') {
        this.reporter.cacheUnavailable('inbound-rate-limit', new Error('timeout'));
        return { allowed: true };
      }
      if (response.success) return { allowed: true };
      const retryAfterSeconds = Math.max(1, Math.ceil((response.reset - Date.now()) / 1_000));
      return { allowed: false, retryAfterSeconds };
    } catch (error) {
      this.reporter.cacheUnavailable('inbound-rate-limit', error);
      return { allowed: true };
    }
  }
}
