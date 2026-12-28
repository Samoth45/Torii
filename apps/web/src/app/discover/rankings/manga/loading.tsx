// Loading state (UI-11, specs 7.3): a grid of placeholders under the title of the page.
import { ScreenSkeleton } from '@torii/ui';
import { getTranslations } from 'next-intl/server';

export default async function MangaRankingLoading() {
  const t = await getTranslations('states');
  return <ScreenSkeleton variant="grid" label={t('loading')} />;
}
