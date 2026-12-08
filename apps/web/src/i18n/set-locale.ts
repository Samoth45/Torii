'use server';
// Language chosen by the user (PREF-03): the `locale` cookie keeps it across visits (D-13, cookie
// exempt from consent: interface personalisation). The settings screen (T-406) calls this action
// and also stores the choice in Dexie.
import { cookies } from 'next/headers';
import { err, ok } from '@torii/shared';
import type { Result } from '@torii/shared';

// A "use server" file exports async functions only: the constants live in locales.ts.
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from './locales';
import type { Locale } from './locales';

export const setLocale = async (locale: string): Promise<Result<Locale, 'PREFERENCE_INVALID'>> => {
  if (!isLocale(locale)) return err('PREFERENCE_INVALID');
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: LOCALE_COOKIE_MAX_AGE,
  });
  return ok(locale);
};
