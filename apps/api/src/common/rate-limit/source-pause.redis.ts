// Pause keys on Upstash (specs 4.4): one EXISTS before each call, one SET with TTL on a refusal.
import type { Redis } from '@upstash/redis';

import type { ErrorReporter } from '../observability/error-reporter.js';
import type { OutboundSource } from './outbound-tokens.js';
import type { SourcePause } from './source-pause.js';

/** The commands of Upstash this adapter uses: tests pass a stub. */
export type PauseRedis = Pick<Redis, 'exists' | 'set'>;

export class RedisSourcePause implements SourcePause {
  constructor(
    private readonly redis: PauseRedis,
    private readonly redisPrefix: string,
    private readonly reporter: ErrorReporter,
  ) {}

  keyOf(source: OutboundSource): string {
    return `${this.redisPrefix}:pause:${source}`;
  }

  async isPaused(source: OutboundSource): Promise<boolean> {
    try {
      return (await this.redis.exists(this.keyOf(source))) > 0;
    } catch (error) {
      this.reporter.cacheUnavailable('source-pause', error);
      return false;
    }
  }

  async pause(source: OutboundSource, seconds: number): Promise<void> {
    try {
      await this.redis.set(this.keyOf(source), 1, { ex: seconds });
    } catch (error) {
      this.reporter.cacheUnavailable('source-pause', error);
    }
  }
}
