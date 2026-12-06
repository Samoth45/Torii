// Root layout (specs 7.1). Language from next-intl (T-111, D-13): `lang` follows the interface
// language, client components get it through NextIntlClientProvider. Theme, fonts and the other
// providers come with M2.
import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations('metadata');
  return { title: t('title'), description: t('description') };
};

export default async function RootLayout({ children }: { readonly children: ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
