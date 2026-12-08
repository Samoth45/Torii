// Sync protocol messages (specs 5.1). `value` stays unknown in an operation: the server checks it
// per field (entryFieldSchemas, preferenceFieldSchemas) and answers one result per operation.
import { z } from 'zod';

import { errorCodeSchema } from '../errors.js';
import { serverActivityDaySchema } from './activity.js';
import { isoDateSchema, operationOriginSchema, timestampSchema, workIdSchema } from './common.js';
import { entryFieldSchema, serverEntrySchema, statusSchema } from './entry.js';
import { preferenceFieldSchema, serverPreferencesSchema } from './preferences.js';

const operationBase = {
  /** Increasing per device (Dexie auto-increment). */
  number: z.number().int().positive(),
  /** UUID v7, for traces. */
  id: z.uuid({ version: 'v7' }),
};

export const operationSchema = z.discriminatedUnion('type', [
  z.object({
    ...operationBase,
    type: z.literal('entry.set'),
    origin: operationOriginSchema,
    workId: workIdSchema,
    field: entryFieldSchema,
    value: z.unknown(),
    clientTime: timestampSchema,
    /** Local day of the action (activity log). */
    day: isoDateSchema,
  }),
  z.object({
    ...operationBase,
    type: z.literal('entry.delete'),
    origin: operationOriginSchema,
    workId: workIdSchema,
    clientTime: timestampSchema,
  }),
  z.object({
    ...operationBase,
    type: z.literal('preference.set'),
    origin: operationOriginSchema,
    field: preferenceFieldSchema,
    value: z.unknown(),
    clientTime: timestampSchema,
  }),
  // No origin: always a transfer of existing history (D-25).
  z.object({
    ...operationBase,
    type: z.literal('activity.merge'),
    workId: workIdSchema,
    day: isoDateSchema,
    units: z.number().int().nonnegative(),
    completed: z.boolean(),
    finalStatus: statusSchema.nullable(),
  }),
]);
export type Operation = z.infer<typeof operationSchema>;

export const pushRequestSchema = z.object({
  deviceId: z.string().min(1),
  /** Sorted by increasing `number`. */
  operations: z.array(operationSchema),
});
export type PushRequest = z.infer<typeof pushRequestSchema>;

export const pushResponseSchema = z.object({
  lastProcessed: z.number().int().nonnegative(),
  results: z.array(
    z.object({
      number: z.number().int().positive(),
      outcome: z.enum(['applied', 'stale', 'rejected', 'retry']),
      code: errorCodeSchema.optional(),
      serverValue: z.unknown().optional(),
    }),
  ),
});
export type PushResponse = z.infer<typeof pushResponseSchema>;

/** Entry deleted on the server (D-05): only its id and version are sent. */
export const deletedEntrySchema = z.object({
  workId: workIdSchema,
  deleted: z.literal(true),
  version: z.number().int().nonnegative(),
});

export const pullResponseSchema = z.object({
  entries: z.array(z.union([serverEntrySchema, deletedEntrySchema])),
  preferences: serverPreferencesSchema.nullable(),
  activityDays: z.array(serverActivityDaySchema),
  /** max(version) of the page. */
  cursor: z.number().int().nonnegative(),
  hasMore: z.boolean(),
});
export type PullResponse = z.infer<typeof pullResponseSchema>;
