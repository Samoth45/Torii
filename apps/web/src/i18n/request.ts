// next-intl request configuration, without i18n routing (D-13, NFR-I18N-03): the language comes from
// the `locale` cookie, otherwise from Accept-Language. Read by the next-intl plugin (next.config.ts).
import { cookies, headers } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';

import { intlConfig } from './config';
import { LOCALE_COOKIE, resolveLocale } from './locales';

export default getRequestConfig(async () => {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  return intlConfig(
    resolveLocale({
      cookie: cookieStore.get(LOCALE_COOKIE)?.value,
      acceptLanguage: headerStore.get('accept-language'),
    }),
  );
});
