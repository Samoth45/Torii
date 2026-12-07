// Footer of every page (LEG-05): links to the legal pages, in the interface language. Rendered on
// the server from the root layout, so no page can miss it.
import { Footer } from '@torii/ui';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { legalRoutes } from './routes';
import type { LegalPage } from './routes';

export async function SiteFooter() {
  const t = await getTranslations('footer');
  const pages = Object.keys(legalRoutes) as LegalPage[];
  return (
    <Footer
      label={t('label')}
      links={pages.map((page) => ({ href: legalRoutes[page], label: t(page) }))}
      linkComponent={Link}
    />
  );
}
