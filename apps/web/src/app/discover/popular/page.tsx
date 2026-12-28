// Popular works (specs 7.1, DISC-06, T-312): the anime and manga blocks are read apart, one may
// fail alone. Both down: the error state.
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { getPopularAnime, getPopularManga } from '../../../features/catalog/catalog-api';
import { PopularView } from '../../../features/discover/popular-view';

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations('discover.popular');
  return { title: t('title') };
};

export default async function PopularPage() {
  const [anime, manga] = await Promise.all([getPopularAnime(), getPopularManga()]);
  if (!anime.ok && !manga.ok) throw new Error(anime.error);
  return (
    <PopularView anime={anime.ok ? anime.value : null} manga={manga.ok ? manga.value : null} />
  );
}
