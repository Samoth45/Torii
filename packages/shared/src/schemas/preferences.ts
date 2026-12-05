// Preferences (specs 2.6 `app.preferences`, 3.2). Same rule as entries: one timestamp per field,
// and the server shape is the local shape plus `version`.
import { z } from 'zod';

import { timestampSchema } from './common.js';

const invalid = { error: 'PREFERENCE_INVALID' } as const;

/** Values of each preference. Unknown country, locale, theme or density → PREFERENCE_INVALID. */
export const preferenceFieldSchemas = {
  /** ISO 3166-1 alpha-2, upper case (`char(2)` in specs 2.6). Format only, not the list. */
  country: z
    .string(invalid)
    .regex(/^[A-Z]{2}$/, invalid)
    .nullable(),
  showErotica: z.boolean(invalid),
  /** null: not chosen yet, the browser language applies (T-111). */
  locale: z.enum(['fr', 'en'], invalid).nullable(),
  theme: z.enum(['dark', 'light'], invalid),
  density: z.enum(['cards', 'compact'], invalid),
} as const;

export const preferenceFieldSchema = z.enum([
  'country',
  'showErotica',
  'locale',
  'theme',
  'density',
]);
export type PreferenceField = z.infer<typeof preferenceFieldSchema>;

const preferencesShape = {
  ...preferenceFieldSchemas,
  fieldUpdatedAt: z.record(preferenceFieldSchema, timestampSchema),
  updatedAt: timestampSchema,
};

/** Preferences in the browser: a single Dexie record with key `me` (specs 3.1). */
export const localPreferencesSchema = z.object({ key: z.literal('me'), ...preferencesShape });
export type LocalPreferences = z.infer<typeof localPreferencesSchema>;

/** Preferences sent by the server: the local shape (without the Dexie key) plus `version`. */
export const serverPreferencesSchema = z.object({
  ...preferencesShape,
  version: z.number().int().nonnegative(),
});
export type ServerPreferences = z.infer<typeof serverPreferencesSchema>;
