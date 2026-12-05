// Drizzle schema (specs 2.1, D-20): every table lives in the Postgres schema `app`.
// Tables are added by the tasks that need them (new-migration skill).
import { pgSchema } from 'drizzle-orm/pg-core';

export const app = pgSchema('app');
