// Search page of « Découvrir ». In a route group: its loading state must not cover the other
// pages of `/discover`, whose layouts redirect with a real status code.
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { DiscoverSection } from '../../../features/discover/discover-section';

export default async function SearchLayout({ children }: { readonly children: ReactNode }) {
  const t = await getTranslations('discover');
  return (
    <DiscoverSection title={t('title')} current="search">
      {children}
    </DiscoverSection>
  );
}
