// Title of the popular page, kept while it loads.
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { DiscoverSection } from '../../../features/discover/discover-section';

export default async function PopularLayout({ children }: { readonly children: ReactNode }) {
  const t = await getTranslations('discover.popular');
  return (
    <DiscoverSection title={t('title')} current="popular">
      {children}
    </DiscoverSection>
  );
}
