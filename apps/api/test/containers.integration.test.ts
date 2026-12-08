// The two helpers together, as the API integration tests will use them (T-105).
import { startTestDatabase } from '@torii/db/testing';
import type { TestDatabase } from '@torii/db/testing';
import { Redis } from '@upstash/redis';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { startTestRedis } from './support/redis.js';
import type { TestRedis } from './support/redis.js';

let database: TestDatabase;
let redis: TestRedis;

beforeAll(async () => {
  [database, redis] = await Promise.all([startTestDatabase(), startTestRedis()]);
});

afterAll(async () => {
  await Promise.all([database?.stop(), redis?.stop()]);
});

describe('integration containers', () => {
  it('[NFR-MAINT-02] runs a Postgres query and a Redis command', async () => {
    const sql = postgres(database.url, { max: 1 });
    try {
      const [row] = await sql<{ answer: number }[]>`select 42 as answer`;
      expect(row?.answer).toBe(42);
    } finally {
      await sql.end();
    }

    const client = new Redis({ url: redis.url, token: redis.token });
    expect(await client.dbsize()).toBe(0);
    await client.set('ci:ping', 'pong');
    expect(await client.get('ci:ping')).toBe('pong');
  });
});
