import { z } from 'zod';

/** Calendar date `YYYY-MM-DD` (specs 3.2), checked as a real date. */
export const isoDateSchema = z.iso.date();

/** Timestamp in milliseconds since the epoch (specs 3.2). */
export const timestampSchema = z.number().int().nonnegative();

/** Identifier of a work: `works.id` is a uuid (specs 2.4, D-09). */
export const workIdSchema = z.uuid();

/** Origin of an operation (D-25). */
export const operationOriginSchema = z.enum(['user', 'import', 'migration']);
export type OperationOrigin = z.infer<typeof operationOriginSchema>;
