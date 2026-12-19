// Loading state of the Discover page (UI-11, specs 7.3): a grid of placeholders.
import { ScreenSkeleton } from '@torii/ui';
import { getTranslations } from 'next-intl/server';

export default async function DiscoverLoading() {
  const t = await getTranslations('discover.results');
  return <ScreenSkeleton variant="grid" label={t('loading')} className="pt-6" />;
}
