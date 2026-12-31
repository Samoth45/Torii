// Loading state (UI-11, specs 7.3): a grid of placeholders.
import { ScreenSkeleton } from '@torii/ui';
import { getTranslations } from 'next-intl/server';

export default async function StudioLoading() {
  const t = await getTranslations('states');
  return <ScreenSkeleton variant="grid" label={t('loading')} className="py-6 md:py-8" />;
}
