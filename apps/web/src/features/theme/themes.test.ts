import { describe, expect, it } from 'vitest';

import { defaultTheme, resolveTheme } from './themes';

describe('theme of a request', () => {
  it('[UI-01] dark theme is the default regardless of system preference', () => {
    // First visit: no cookie. The system preference (Sec-CH-Prefers-Color-Scheme) is never read.
    expect(defaultTheme).toBe('dark');
    expect(resolveTheme(undefined)).toBe('dark');
  });

  it('[UI-01] the theme cookie wins, an unknown value falls back to dark', () => {
    expect(resolveTheme('light')).toBe('light');
    expect(resolveTheme('dark')).toBe('dark');
    expect(resolveTheme('blue')).toBe('dark');
    expect(resolveTheme('')).toBe('dark');
  });
});
