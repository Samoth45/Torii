import { createFormatter } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { formats } from './formats';

const at = new Date('2026-12-06T10:00:00Z');
const formatter = (locale: 'fr' | 'en') => createFormatter({ locale, formats, timeZone: 'UTC' });

/** Intl puts narrow no-break spaces in French numbers: compare with plain spaces. */
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('locale formats', () => {
  it('[NFR-I18N-02] dates are formatted per locale', () => {
    expect(formatter('fr').dateTime(at, 'long')).toBe('6 décembre 2026');
    expect(formatter('en').dateTime(at, 'long')).toBe('December 6, 2026');
    expect(formatter('fr').dateTime(at, 'short')).toBe('6 déc. 2026');
    expect(formatter('en').dateTime(at, 'short')).toBe('Dec 6, 2026');
  });

  it('[NFR-I18N-02] numbers are formatted per locale', () => {
    expect(plain(formatter('fr').number(12345.5, 'decimal'))).toBe('12 345,5');
    expect(formatter('en').number(12345.5, 'decimal')).toBe('12,345.5');
  });

  it('[NFR-I18N-02] relative times are formatted per locale', () => {
    const before = new Date('2026-12-04T10:00:00Z');
    expect(formatter('fr').relativeTime(before, at)).toBe('il y a 2 jours');
    expect(formatter('en').relativeTime(before, at)).toBe('2 days ago');
  });
});
