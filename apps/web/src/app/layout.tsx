// Root layout (specs 7.1). Language from next-intl (T-111, D-13): `lang` follows the interface
// language, client components get it through NextIntlClientProvider. Theme (T-203, D-14):
// `data-theme` comes from the `theme` cookie at server render, dark by default, so a reload never
// flashes the other theme. Navigation (T-207): top bar above `breakpoint-md`, tab bar below it,
// footer with the legal links on every page (UI-03, LEG-05); the body leaves room for the tab bar.
// Layout (T-209): Inter downloaded at build and served by the app (NFR-RGPD-09, specs 7.6); the
// content spans the full width up to `content-max`, with the page margins (UI-05, D-52).
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { AppBottomTabBar, AppTopBar } from '../features/navigation/app-navigation';
import { SiteFooter } from '../features/navigation/site-footer';
import { QueryProvider } from '../features/query/query-provider';
import { getTheme } from '../features/theme/get-theme';
import { ThemeToggleContainer } from '../features/theme/theme-toggle-container';

import './globals.css';

// Self-hosted by next/font: `--font-inter` feeds `--font-sans` (globals.css).
const inter = Inter({ subsets: ['latin', 'latin-ext'], variable: '--font-inter', display: 'swap' });

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations('metadata');
  return { title: t('title'), description: t('description') };
};

export default async function RootLayout({ children }: { readonly children: ReactNode }) {
  const [locale, theme] = await Promise.all([getLocale(), getTheme()]);
  return (
    <html lang={locale} data-theme={theme} className={inter.variable}>
      <body className="flex min-h-dvh flex-col pb-tabbar">
        <NextIntlClientProvider>
          <QueryProvider>
            <AppTopBar actions={<ThemeToggleContainer initialTheme={theme} />} />
            <main className="mx-auto w-full max-w-(--content-max) flex-1 px-page">{children}</main>
            <SiteFooter />
            <AppBottomTabBar />
          </QueryProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
