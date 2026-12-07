// Outbound tokens on Upstash (specs 4.4, D-44): fixed window of one second per source, without
// ephemeral cache (3 commands per call, 2 per retry). The library would let a call through when
// Redis is slow (`timeout`): it is turned off, and the whole wait is bounded here instead. A token
// answered after the end of its window is dropped, so a slow Redis never lets an extra call out.
import { Ratelimit } from '@upstash/ratelimit';
import type { Redis } from '@upstash/redis';

import type { ErrorReporter } from '../observability/error-reporter.js';
import { OUTBOUND_LIMITS, OUTBOUND_WAIT_MS } from './outbound-tokens.js';
import type { OutboundSource, OutboundTokens } from './outbound-tokens.js';

const TIMED_OUT = Symbol('timedOut');

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

/** The promise, or TIMED_OUT after `ms`; the timer is cleared either way. */
const withDeadline = async <T>(promise: Promise<T>, ms: number): Promise<T | typeof TIMED_OUT> => {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
};

export class RedisOutboundTokens implements OutboundTokens {
  private readonly limiters: ReadonlyMap<OutboundSource, Ratelimit>;

  constructor(
    redis: Redis,
    redisPrefix: string,
    private readonly reporter: ErrorReporter,
    limits: Readonly<Record<OutboundSource, number>> = OUTBOUND_LIMITS,
    private readonly waitMs = OUTBOUND_WAIT_MS,
  ) {
    this.limiters = new Map(
      (Object.keys(limits) as OutboundSource[]).map((source) => {
        const limiter = new Ratelimit({
          redis,
          limiter: Ratelimit.fixedWindow(limits[source], '1 s'),
          prefix: `${redisPrefix}:token:${source}`,
          analytics: false,
          ephemeralCache: false,
          timeout: 0,
        });
        return [source, limiter] as const;
      }),
    );
  }

  async acquire(source: OutboundSource): Promise<boolean> {
    const limiter = this.limiters.get(source);
    if (limiter === undefined) throw new Error(`Unknown outbound source: ${source}`);
    const deadline = Date.now() + this.waitMs;
    try {
      for (;;) {
        const remaining = deadline - Date.now();
        if (remaining <= 0) return false;
        const response = await withDeadline(limiter.limit(source), remaining);
        if (response === TIMED_OUT) return false;
        // A token is good only in its own window. Answered after that window, the call would go
        // out in the next one, outside its quota, and the request may even have been counted in
        // an expired key (the window key expires 1 s after its first use): try again.
        if (response.success && Date.now() < response.reset) return true;
        if (response.success) continue;
        if (response.reset >= deadline) return false;
        await sleep(response.reset - Date.now());
      }
    } catch (error) {
      this.reporter.cacheUnavailable('outbound-token', error);
      return false;
    }
  }
}
