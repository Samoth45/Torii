import { describe, expect, it } from 'vitest';

import { countryFromLanguage, countryOptions } from './country';

describe('country of the availability block', () => {
  it('[DISPO-02] country is preselected from a browser language with a region', () => {
    expect(countryFromLanguage('fr-FR')).toBe('FR');
    expect(countryFromLanguage('en-GB')).toBe('GB');
    expect(countryFromLanguage('fr-ca')).toBe('CA');
    expect(countryFromLanguage('zh-Hant-TW')).toBe('TW');
  });

  it('[DISPO-02] a language without region gives no country', () => {
    expect(countryFromLanguage('fr')).toBeNull();
    expect(countryFromLanguage('en')).toBeNull();
    expect(countryFromLanguage(undefined)).toBeNull();
    expect(countryFromLanguage('')).toBeNull();
    // A UN M.49 area is not a country; an invalid tag is ignored.
    expect(countryFromLanguage('es-419')).toBeNull();
    expect(countryFromLanguage('not a tag')).toBeNull();
  });

  it('[DISPO-02] countries are named and sorted in the interface language', () => {
    const fr = countryOptions('fr');
    expect(fr).toHaveLength(249);
    expect(fr.find((option) => option.value === 'DE')?.label).toBe('Allemagne');
    const labels = fr.map((option) => option.label);
    expect(labels.indexOf('Allemagne')).toBeLessThan(labels.indexOf('France'));
    expect(countryOptions('en').find((option) => option.value === 'DE')?.label).toBe('Germany');
  });
});
