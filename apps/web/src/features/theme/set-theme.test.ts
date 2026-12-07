import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resolveTheme, THEME_COOKIE_MAX_AGE } from './themes';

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

const actions = await import('./set-theme');
const { setTheme } = actions;

beforeEach(() => {
  jar.clear();
});

describe('theme preference', () => {
  it('[PREF-04] chosen theme is stored in the theme cookie for the next visits', async () => {
    expect(await setTheme('light')).toEqual({ ok: true, value: 'light' });

    const cookie = jar.get('theme');
    expect(cookie?.value).toBe('light');
    expect(cookie?.options).toMatchObject({
      path: '/',
      sameSite: 'lax',
      maxAge: THEME_COOKIE_MAX_AGE,
    });
    expect(THEME_COOKIE_MAX_AGE).toBe(365 * 24 * 60 * 60);
    // Next visit: the server renders the chosen theme.
    expect(resolveTheme(cookie?.value)).toBe('light');
  });

  it('[PREF-04] an unknown theme is rejected and nothing is stored', async () => {
    expect(await setTheme('blue')).toMatchObject({ ok: false, error: 'PREFERENCE_INVALID' });
    expect(jar.size).toBe(0);
  });

  it('[PREF-04] the theme action module exports only async functions', () => {
    // Next.js refuses any other export of a "use server" file: the action would fail with a 500.
    for (const value of Object.values(actions)) {
      expect(value).toBeTypeOf('function');
      expect((value as () => unknown).constructor.name).toBe('AsyncFunction');
    }
  });
});
