// Season page (specs 7.1, DISC-03, T-312): Server Component, every work of the season.
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { getAnimeSeason } from '../../../../../features/catalog/catalog-api';
import { parseSeasonParams } from '../../../../../features/discover/season-params';
import type { SeasonRouteParams } from '../../../../../features/discover/season-params';
import { SeasonView } from '../../../../../features/discover/season-view';

type Props = { readonly params: Promise<SeasonRouteParams> };

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const season = parseSeasonParams(await params);
  if (season === null) return {};
  const t = await getTranslations('anime');
  return { title: t('season', { season: season.season, year: String(season.year) }) };
};

export default async function SeasonPage({ params }: Props) {
  const season = parseSeasonParams(await params);
  // The layout already redirected.
  if (season === null) return null;
  const works = await getAnimeSeason(season);
  if (!works.ok) throw new Error(works.error);
  return <SeasonView works={works.value} />;
}
