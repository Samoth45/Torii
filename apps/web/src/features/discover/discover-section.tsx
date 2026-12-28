// Title of a « Découvrir » page and, right under it, the links to its four pages (UI-03, T-312):
// search, current season, rankings, popular. Rendered by the layout of each page, so it stays in
// place while the page loads, fails or is offline.
import { SectionNav } from '@torii/ui';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { discoverPageHref, discoverPages } from '../navigation/routes';
import type { DiscoverPage } from '../navigation/routes';

export async function DiscoverSection({
  title,
  current,
  children,
}: {
  readonly title: string;
  readonly current: DiscoverPage;
  readonly children: ReactNode;
}) {
  const t = await getTranslations('discover');
  const now = Date.now();
  return (
    <div className="flex flex-col gap-6 py-6 md:py-8">
      <div className="flex flex-col gap-3">
        <h1 className="text-h1 text-text">{title}</h1>
        <SectionNav
          label={t('title')}
          current={current}
          items={discoverPages.map((page) => ({
            key: page,
            href: discoverPageHref(page, now),
            label: t('pages', { page }),
          }))}
          linkComponent={Link}
        />
      </div>
      {children}
    </div>
  );
}
