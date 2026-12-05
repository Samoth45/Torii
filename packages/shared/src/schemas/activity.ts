// Activity days (specs 2.6 `app.activity_days`, D-16, D-25). Only `user` operations feed them.
import { z } from 'zod';

import { isoDateSchema, workIdSchema } from './common.js';
import { statusSchema } from './entry.js';

const activityDayShape = {
  workId: workIdSchema,
  /** Local day of the user, carried by the operation. */
  day: isoDateSchema,
  /** Episodes or chapters added that day. */
  units: z.number().int().nonnegative(),
  completed: z.boolean(),
  /** Last status reached that day. */
  finalStatus: statusSchema.nullable(),
};

/** Activity day in the browser (Dexie `activityDays`, key `[workId+day]`). */
export const localActivityDaySchema = z.object(activityDayShape);
export type LocalActivityDay = z.infer<typeof localActivityDaySchema>;

/** Activity day sent by the server: the local shape plus `version`. */
export const serverActivityDaySchema = z.object({
  ...activityDayShape,
  version: z.number().int().nonnegative(),
});
export type ServerActivityDay = z.infer<typeof serverActivityDaySchema>;
