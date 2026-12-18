// Country of « Où regarder » (DISPO-01, DISPO-02, PREF-01), single entry point: `useCountry`.
// Until T-406 the preference is not stored: the country is pre-selected from the browser language
// when it names a region (`fr-FR` → FR, `en-GB` → GB). A bare language (`fr`, `en`) gives no country:
// the selector waits for a choice. Never an IP geolocation. A choice holds for the visit only.
// T-406 plugs the Dexie preference here, in `useCountry`, and nowhere else.
import { ISO_COUNTRY_CODES } from '@torii/shared';
import { useState, useSyncExternalStore } from 'react';

/** Region of a BCP 47 language tag, when it is an ISO 3166-1 country. */
export const countryFromLanguage = (language: string | undefined): string | null => {
  if (language === undefined || language === '') return null;
  let region: string | undefined;
  try {
    region = new Intl.Locale(language).region;
  } catch {
    return null;
  }
  return region !== undefined && ISO_COUNTRY_CODES.has(region) ? region : null;
};

export type CountryOption = { readonly value: string; readonly label: string };

/** Every country with its name in the interface language, sorted by that name. */
export const countryOptions = (locale: string): CountryOption[] => {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  const collator = new Intl.Collator(locale);
  return [...ISO_COUNTRY_CODES]
    .map((code) => ({ value: code, label: names.of(code) ?? code }))
    .sort((a, b) => collator.compare(a.label, b.label));
};

const noSubscription = () => () => undefined;

/**
 * The country in use: `undefined` until the browser is read (server render, before hydration),
 * `null` when none is known, otherwise an ISO code. `setCountry` changes it for the visit.
 */
export const useCountry = (): readonly [string | null | undefined, (country: string) => void] => {
  const browserCountry = useSyncExternalStore(
    noSubscription,
    () => countryFromLanguage(navigator.language),
    () => undefined,
  );
  const [chosen, setChosen] = useState<string | null>(null);
  return [chosen ?? browserCountry, setChosen] as const;
};
