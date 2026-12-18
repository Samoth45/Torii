// Dedicated 404 of the anime and manga pages (UI-11, specs 7.3): unknown or excluded work.
import { EmptyState, buttonVariants } from '@torii/ui';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { navRoutes } from '../navigation/routes';

export async function WorkNotFound() {
  const t = await getTranslations('work.notFound');
  return (
    <EmptyState
      title={t('title')}
      description={t('description')}
      action={
        <Link href={navRoutes.discover} className={buttonVariants({ variant: 'secondary' })}>
          {t('action')}
        </Link>
      }
    />
  );
}
