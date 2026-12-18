// Loading state of the work page (UI-11, specs 7.3): header and blocks as placeholders.
import { ScreenSkeleton } from '@torii/ui';
import { getTranslations } from 'next-intl/server';

export default async function AnimeLoading() {
  const t = await getTranslations('anime');
  return <ScreenSkeleton variant="detail" label={t('loading')} className="pt-6" />;
}
