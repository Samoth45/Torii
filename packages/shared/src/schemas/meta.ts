// Dexie `meta` table (specs 3.1, 3.2): one record per key. Sources of the values:
// - mode: 'account' (specs 5.6, 7.1), 'guest' (glossary, T-103);
// - syncState: the four indicator states of specs 5.3 (SYNC-02 CA2);
// - userId: `app.users.id` is a uuid (specs 2.5); cursor: max(version) received (specs 5.1, 5.4).
import { z } from 'zod';

import { timestampSchema } from './common.js';

export const metaKeySchema = z.enum([
  'mode',
  'userId',
  'deviceId',
  'cursor',
  'lastSyncAt',
  'syncState',
]);
export type MetaKey = z.infer<typeof metaKeySchema>;

export const modeSchema = z.enum(['guest', 'account']);
export type Mode = z.infer<typeof modeSchema>;

export const syncStateSchema = z.enum(['synced', 'pending', 'offline', 'error']);
export type SyncState = z.infer<typeof syncStateSchema>;

export const metaSchema = z.discriminatedUnion('key', [
  z.object({ key: z.literal('mode'), value: modeSchema }),
  z.object({ key: z.literal('userId'), value: z.uuid() }),
  z.object({ key: z.literal('deviceId'), value: z.string().min(1) }),
  z.object({ key: z.literal('cursor'), value: z.number().int().nonnegative() }),
  z.object({ key: z.literal('lastSyncAt'), value: timestampSchema }),
  z.object({ key: z.literal('syncState'), value: syncStateSchema }),
]);
export type Meta = z.infer<typeof metaSchema>;
