// Types of next-intl (D-13): keys of `t()` checked against the French catalog, locales from i18n/locales.
import type messages from '../messages/fr.json';
import type { formats } from './i18n/formats';
import type { Locale } from './i18n/locales';

declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
    Formats: typeof formats;
  }
}
