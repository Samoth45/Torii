// Anime ranking (specs 7.1, DISC-04, T-312): Server Component, filters in the URL.
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { getAnimeRanking } from '../../../../features/catalog/catalog-api';
import { AnimeRankingView } from '../../../../features/discover/anime-ranking-view';
import type { SearchParams } from '../../../../features/discover/discover-params';
import { parseAnimeRankingParams } from '../../../../features/discover/ranking-params';

type Props = { readonly searchParams: Promise<SearchParams> };

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations('discover.rankings');
  return { title: t('pageTitle', { type: 'anime' }) };
};

export default async function AnimeRankingPage({ searchParams }: Props) {
  const state = parseAnimeRankingParams(await searchParams);
  const ranking = await getAnimeRanking(state);
  if (!ranking.ok) throw new Error(ranking.error);
  return <AnimeRankingView state={state} ranking={ranking.value} />;
}
