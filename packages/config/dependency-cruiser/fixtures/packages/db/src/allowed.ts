import { pgTable } from 'drizzle-orm/pg-core';
import type { Result } from '@torii/shared';

export const table = pgTable;
export type DbResult = Result<void>;
