// Client options and types with Drizzle 0.45 and postgres.js 4 (V-04 E-24 and E-28).
import { sql } from 'drizzle-orm';
import { date, integer, jsonb, text, timestamp } from 'drizzle-orm/pg-core';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDbClient } from './client.js';
import type { DbClient } from './client.js';
import { app } from './schema/index.js';
import { startTestDatabase } from './testing/postgres.js';
import type { TestDatabase } from './testing/postgres.js';

const typeProbes = app.table('type_probes', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  changedAt: timestamp('changed_at', { withTimezone: true, mode: 'date' }).notNull(),
  changedAtText: timestamp('changed_at_text', { withTimezone: true, mode: 'string' }).notNull(),
  startedOn: date('started_on', { mode: 'string' }).notNull(),
  payload: jsonb('payload')
    .$type<{ title: string; tags: string[]; score: number | null }>()
    .notNull(),
  titles: text('titles').array().notNull(),
  episodes: integer('episodes').array().notNull(),
});

let database: TestDatabase;
let api: DbClient;

beforeAll(async () => {
  database = await startTestDatabase();
  const admin = postgres(database.url, { max: 1, onnotice: () => {} });
  try {
    await admin.unsafe(`
      create table app.type_probes (
        id integer primary key generated always as identity,
        changed_at timestamptz not null,
        changed_at_text timestamptz not null,
        started_on date not null,
        payload jsonb not null,
        titles text[] not null,
        episodes integer[] not null
      );
      grant select, insert on app.type_probes to app_api;
    `);
  } finally {
    await admin.end();
  }
  api = createDbClient({ kind: 'api', url: database.urlFor('app_api'), ssl: false });
});

afterAll(async () => {
  await api?.close();
  await database?.stop();
});

describe('database client', () => {
  it('[D-42] more than max concurrent queries outside a transaction all complete', async () => {
    const results = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        api.db.execute<{ n: number }>(sql`select ${i}::int as n, pg_sleep(0.02)`),
      ),
    );
    expect(results.map((r) => r[0]?.n)).toEqual(Array.from({ length: 25 }, (_, i) => i));
  });

  it('[ADR-012] timestamptz, date, jsonb and arrays round trip unchanged', async () => {
    const value = {
      changedAt: new Date('2026-12-31T23:30:00.123Z'),
      changedAtText: '1970-01-01T00:00:00Z',
      startedOn: '2026-01-01',
      payload: {
        title: 'Frieren — 葬送のフリーレン',
        tags: ['fantasy', "l'aventure"],
        score: null,
      },
      titles: ['Frieren', 'Sousou no Frieren', 'a "quoted", {braced} title'],
      episodes: [1, 28, 0],
    };
    const [inserted] = await api.db.insert(typeProbes).values(value).returning();
    const { changedAtText, ...rest } = value;
    expect(inserted).toMatchObject(rest);
    expect(new Date(inserted!.changedAtText).toISOString()).toBe(
      new Date(changedAtText).toISOString(),
    );
    const [read] = await api.db.select().from(typeProbes);
    expect(read).toEqual(inserted);
  });
});
