// Interface languages (LANG-01, D-13). No language in the URL (NFR-I18N-03): the language comes
// from the `locale` cookie, written only when the user picks a language (PREF-03), otherwise from
// the browser's Accept-Language, otherwise English.
export const locales = ['fr', 'en'] as const;
export type Locale = (typeof locales)[number];

/** Language of a browser that asks for neither French nor English (D-13). */
export const defaultLocale: Locale = 'en';

export const LOCALE_COOKIE = 'locale';

/** One year, in seconds. */
export const LOCALE_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && (locales as readonly string[]).includes(value);

/** Best supported language of an Accept-Language header (RFC 9110 § 12.5.4), by weight then order. */
export const negotiateLocale = (acceptLanguage: string | null | undefined): Locale => {
  const ranges = (acceptLanguage ?? '')
    .split(',')
    .map((part, index) => {
      const [range = '', ...params] = part.trim().split(';');
      const q = params.map((param) => /^\s*q=([\d.]+)\s*$/i.exec(param)?.[1]).find(Boolean);
      return { language: range.trim().toLowerCase().split('-')[0], weight: Number(q ?? 1), index };
    })
    .filter(({ weight }) => Number.isFinite(weight) && weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  return ranges.map(({ language }) => language).find(isLocale) ?? defaultLocale;
};

export const resolveLocale = ({
  cookie,
  acceptLanguage,
}: {
  readonly cookie: string | undefined;
  readonly acceptLanguage: string | null;
}): Locale => (isLocale(cookie) ? cookie : negotiateLocale(acceptLanguage));
