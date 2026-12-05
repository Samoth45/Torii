// Health check (ADR-024, specs 4.3, NFR-OPS-01): Postgres and Redis, each bounded in time.
import { Inject, Injectable } from '@nestjs/common';
import type { DbClient } from '@torii/db';
import type { Redis } from '@upstash/redis';
import { sql } from 'drizzle-orm';

import { REDIS } from '../common/cache/cache.module.js';
import { DB } from '../common/db/db.module.js';

export type ComponentStatus = 'ok' | 'down';

export interface HealthReport {
  readonly postgres: ComponentStatus;
  readonly redis: ComponentStatus;
}

/** Below the 10 s query timeout of the API client (D-42): a stuck pooler reports `down`. */
export const HEALTH_CHECK_TIMEOUT_MS = 5_000;

const probe = async (check: () => Promise<unknown>): Promise<ComponentStatus> => {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), HEALTH_CHECK_TIMEOUT_MS);
  });
  try {
    await Promise.race([check(), timeout]);
    return 'ok';
  } catch {
    // The cause is not reported: the response stays a status, and the job check only needs that.
    return 'down';
  } finally {
    clearTimeout(timer);
  }
};

@Injectable()
export class HealthService {
  constructor(
    @Inject(DB) private readonly db: DbClient,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async check(): Promise<HealthReport> {
    const [postgres, redis] = await Promise.all([
      probe(() => this.db.db.execute(sql`select 1`)),
      probe(() => this.redis.ping()),
    ]);
    return { postgres, redis };
  }
}
