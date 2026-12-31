// Dedicated 404 of the studio and author pages (UI-11, specs 7.3).
import { EmptyState, buttonVariants } from '@torii/ui';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { navRoutes } from '../navigation/routes';

export async function CreatorNotFound({ kind }: { readonly kind: 'studio' | 'author' }) {
  const t = await getTranslations('creators.notFound');
  const tWork = await getTranslations('work.notFound');
  return (
    <EmptyState
      title={t('title', { kind })}
      description={t('description', { kind })}
      action={
        <Link href={navRoutes.discover} className={buttonVariants({ variant: 'secondary' })}>
          {tWork('action')}
        </Link>
      }
    />
  );
}
