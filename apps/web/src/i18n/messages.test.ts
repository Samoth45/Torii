import { errorCodes } from '@torii/shared';
import { describe, expect, it } from 'vitest';

import { locales } from './locales';
import { findCatalogProblems, loadMessages, messageKeys } from './messages';

describe('message catalogs', () => {
  it('[NFR-I18N-01] every message key exists in both languages', async () => {
    const catalogs = await Promise.all(locales.map(async (locale) => loadMessages(locale)));
    expect(
      findCatalogProblems(Object.fromEntries(locales.map((l, i) => [l, catalogs[i]]))),
    ).toEqual([]);
  });

  it('[NFR-I18N-01] the check reports missing keys, empty texts and mismatched arguments', () => {
    expect(
      findCatalogProblems({
        fr: { a: { b: 'B', c: 'C' }, d: 'D {count}', e: '' },
        en: { a: { b: 'B' }, d: 'D {total}', e: 'E', f: 'F' },
      }),
    ).toEqual([
      'fr: missing f',
      'en: missing a.c',
      'fr: empty e',
      'd: arguments differ (fr: count, en: total)',
    ]);
  });

  it('[NFR-I18N-01] the texts of select and plural branches are not arguments', () => {
    expect(
      findCatalogProblems({
        fr: {
          a: '{kind, select, tv {Série TV} other {Autre {year}}} · {n, plural, one {# min} other {# min}}',
        },
        en: {
          a: '{kind, select, tv {TV series} movie {Movie} other {{year}}} · {n, plural, other {# min}}',
        },
      }),
    ).toEqual([]);
    expect(
      findCatalogProblems({
        fr: { a: '{kind, select, tv {Série TV {year}} other {}}' },
        en: { a: '{kind, select, tv {TV series} other {}}' },
      }),
    ).toEqual(['a: arguments differ (fr: kind, year, en: kind)']);
  });

  it('[NFR-I18N-04] every error code has a translation', async () => {
    for (const locale of locales) {
      const keys = messageKeys(await loadMessages(locale));
      for (const code of Object.keys(errorCodes)) expect(keys).toContain(`errors.${code}`);
    }
  });
});
