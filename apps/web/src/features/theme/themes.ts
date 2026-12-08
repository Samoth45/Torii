// Theme of the interface (UI-01, PREF-04, D-14). Dark by default, whatever the system prefers: the
// `theme` cookie holds the user's choice and is read at server render to set `data-theme` on
// <html>, so the chosen theme is painted from the first byte, without a flash.
import { preferenceFieldSchemas } from '@torii/shared';
import type { LocalPreferences } from '@torii/shared';

export type Theme = LocalPreferences['theme'];

export const THEME_COOKIE = 'theme';

/** One year, in seconds. */
export const THEME_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

export const defaultTheme: Theme = 'dark';

export const isTheme = (value: unknown): value is Theme =>
  preferenceFieldSchemas.theme.safeParse(value).success;

/** Theme of a request: the cookie if it holds a theme, otherwise dark. */
export const resolveTheme = (cookie: string | undefined): Theme =>
  isTheme(cookie) ? cookie : defaultTheme;
