import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resolveLocale } from './locales';

/** Cookie jar of the browser between two visits. */
const jar = new Map<string, { value: string; options: Record<string, unknown> }>();

vi.mock('next/headers', () => ({
  cookies: () =>
    Promise.resolve({
      set: (name: string, value: string, options: Record<string, unknown>) => {
        jar.set(name, { value, options });
      },
    }),
}));

const { LOCALE_COOKIE_MAX_AGE, setLocale } = await import('./set-locale');

beforeEach(() => {
  jar.clear();
});

describe('language preference', () => {
  it('[PREF-03] chosen language persists across visits', async () => {
    expect(await setLocale('en')).toEqual({ ok: true, value: 'en' });

    const cookie = jar.get('locale');
    expect(cookie?.value).toBe('en');
    expect(cookie?.options).toMatchObject({
      path: '/',
      sameSite: 'lax',
      maxAge: LOCALE_COOKIE_MAX_AGE,
    });
    expect(LOCALE_COOKIE_MAX_AGE).toBe(365 * 24 * 60 * 60);
    // Next visit, from a French browser: the choice wins.
    expect(resolveLocale({ cookie: cookie?.value, acceptLanguage: 'fr-FR,fr;q=0.9' })).toBe('en');
  });

  it('[PREF-03] an unsupported language is rejected and nothing is stored', async () => {
    expect(await setLocale('de')).toMatchObject({ ok: false, error: 'PREFERENCE_INVALID' });
    expect(jar.size).toBe(0);
  });
});
