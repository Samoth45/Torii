'use server';
// Theme chosen by the user (PREF-04): the `theme` cookie keeps it across visits and lets the
// server render it without a flash (D-14, cookie exempt from consent: interface personalisation).
// The settings screen (T-406) also stores the choice in the Dexie preferences.
import { cookies } from 'next/headers';
import { err, ok } from '@torii/shared';
import type { Result } from '@torii/shared';

// A "use server" file exports async functions only: the constants live in themes.ts.
import { isTheme, THEME_COOKIE, THEME_COOKIE_MAX_AGE } from './themes';
import type { Theme } from './themes';

export const setTheme = async (theme: string): Promise<Result<Theme, 'PREFERENCE_INVALID'>> => {
  if (!isTheme(theme)) return err('PREFERENCE_INVALID');
  (await cookies()).set(THEME_COOKIE, theme, {
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: THEME_COOKIE_MAX_AGE,
  });
  return ok(theme);
};
