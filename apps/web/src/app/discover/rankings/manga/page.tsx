// Manga ranking (specs 7.1, DISC-05, T-312): the MangaDex rating, named as such. MangaDex down
// without a servable cache: the error state.
import { EmptyState } from '@torii/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { getMangaRanking } from '../../../../features/catalog/catalog-api';
import { MangaRanking } from '../../../../features/discover/ranking-section';
import { OfflineGate } from '../../../../features/network/offline-gate';

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations('discover.rankings');
  return { title: t('pageTitle', { type: 'manga' }) };
};

export default async function MangaRankingPage() {
  const [t, ranking] = await Promise.all([getTranslations('discover'), getMangaRanking()]);
  if (!ranking.ok) throw new Error(ranking.error);
  return (
    <OfflineGate>
      {ranking.value.results.length === 0 ? (
        <EmptyState title={t('empty.title')} description={t('rankings.empty')} />
      ) : (
        <MangaRanking first={ranking.value} />
      )}
    </OfflineGate>
  );
}
