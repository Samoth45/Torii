// List entries (specs 3.2 and 2.6). Each field schema fails with the stable error code of
// specs 4.2 as its message, so the client and the server report the same code (NFR-I18N-04).
import { z } from 'zod';

import { isoDateSchema, timestampSchema, workIdSchema } from './common.js';

/** LIST-02. */
export const statusSchema = z.enum(
  ['current', 'completed', 'paused', 'dropped', 'planning', 'repeating'],
  { error: 'STATUS_INVALID' },
);
export type Status = z.infer<typeof statusSchema>;

/** LIST-04: integer from 1 to 10. */
export const scoreSchema = z
  .number({ error: 'SCORE_OUT_OF_RANGE' })
  .int({ error: 'SCORE_OUT_OF_RANGE' })
  .min(1, { error: 'SCORE_OUT_OF_RANGE' })
  .max(10, { error: 'SCORE_OUT_OF_RANGE' });

/** LIST-03: integer ≥ 0. The upper bound (known total) needs the work: domain rule. */
export const progressSchema = z
  .number({ error: 'PROGRESS_INVALID' })
  .int({ error: 'PROGRESS_INVALID' })
  .min(0, { error: 'PROGRESS_INVALID' });

/** LIST-06. */
export const repeatCountSchema = z.number().int().nonnegative();

export const COMMENT_MAX_LENGTH = 2000;

/**
 * LIST-09, H-08: at most 2000 characters, counted in code points like Postgres `char_length`
 * (the database check of specs 2.6), not in UTF-16 units.
 */
export const commentSchema = z
  .string({ error: 'COMMENT_TOO_LONG' })
  .refine((comment) => [...comment].length <= COMMENT_MAX_LENGTH, { error: 'COMMENT_TOO_LONG' });

/** Synced fields of an entry, each with its own timestamp (ADR-011). */
export const entryFieldSchema = z.enum([
  'status',
  'progress',
  'score',
  'startedOn',
  'finishedOn',
  'repeatCount',
  'isFavorite',
  'comment',
]);
export type EntryField = z.infer<typeof entryFieldSchema>;

/** Value schema of each field, used to check `entry.set` operations. */
export const entryFieldSchemas = {
  status: statusSchema,
  progress: progressSchema,
  score: scoreSchema.nullable(),
  startedOn: isoDateSchema.nullable(),
  finishedOn: isoDateSchema.nullable(),
  repeatCount: repeatCountSchema,
  isFavorite: z.boolean(),
  comment: commentSchema.nullable(),
} as const satisfies Record<EntryField, z.ZodType>;

const entryShape = {
  workId: workIdSchema,
  mediaType: z.string().min(1),
  ...entryFieldSchemas,
  fieldUpdatedAt: z.record(entryFieldSchema, timestampSchema),
  deletedAt: timestampSchema.nullable(),
  updatedAt: timestampSchema,
};

/** LIST-05: the end date is never before the start date. */
const datesInOrder = (entry: { startedOn: string | null; finishedOn: string | null }) =>
  entry.startedOn === null || entry.finishedOn === null || entry.finishedOn >= entry.startedOn;

const datesRule = { error: 'DATES_INCONSISTENT', path: ['finishedOn'] };

/** Entry in the browser (Dexie `entries`). */
export const localEntrySchema = z.object(entryShape).refine(datesInOrder, datesRule);
export type LocalEntry = z.infer<typeof localEntrySchema>;

/** Entry sent by the server: the local shape plus `version` (specs 3.2). */
export const serverEntrySchema = z
  .object({ ...entryShape, version: z.number().int().nonnegative() })
  .refine(datesInOrder, datesRule);
export type ServerEntry = z.infer<typeof serverEntrySchema>;
