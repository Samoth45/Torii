'use client';
// ThemeToggle wired to the app (PREF-04): the new theme is applied at once on <html>, then the
// `theme` cookie is written by the server action so that the next render starts with it (D-14).
import { ThemeToggle } from '@torii/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { setTheme } from './set-theme';
import type { Theme } from './themes';

export function ThemeToggleContainer({ initialTheme }: { readonly initialTheme: Theme }) {
  const t = useTranslations('theme');
  const [theme, setCurrentTheme] = useState(initialTheme);
  return (
    <ThemeToggle
      theme={theme}
      labels={{ toLight: t('toLight'), toDark: t('toDark') }}
      onThemeChange={(next) => {
        setCurrentTheme(next);
        document.documentElement.dataset['theme'] = next;
        void setTheme(next);
      }}
    />
  );
}
