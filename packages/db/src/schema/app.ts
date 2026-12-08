// The Postgres schema `app` that holds every table (specs 2.1, D-20).
import { pgSchema } from 'drizzle-orm/pg-core';

export const app = pgSchema('app');
