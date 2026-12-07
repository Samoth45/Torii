// Root layout (specs 7.1). Language from next-intl (T-111, D-13): `lang` follows the interface
// language, client components get it through NextIntlClientProvider. Theme (T-203, D-14):
// `data-theme` comes from the `theme` cookie at server render, dark by default, so a reload never
// flashes the other theme. Fonts and the other providers come with M2.
import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { getTheme } from '../features/theme/get-theme';

import './globals.css';

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations('metadata');
  return { title: t('title'), description: t('description') };
};

export default async function RootLayout({ children }: { readonly children: ReactNode }) {
  const [locale, theme] = await Promise.all([getLocale(), getTheme()]);
  return (
    <html lang={locale} data-theme={theme}>
      <body>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
