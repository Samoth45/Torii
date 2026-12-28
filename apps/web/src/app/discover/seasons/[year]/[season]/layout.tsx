// Title and season links (DISC-03), above the loading boundary: an URL that is no season opens the
// current one with a real redirect.
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { DiscoverSection } from '../../../../../features/discover/discover-section';
import { SeasonLinks } from '../../../../../features/discover/season-links';
import { parseSeasonParams } from '../../../../../features/discover/season-params';
import type { SeasonRouteParams } from '../../../../../features/discover/season-params';
import { currentSeasonHref } from '../../../../../features/navigation/routes';

export default async function SeasonLayout({
  params,
  children,
}: {
  readonly params: Promise<SeasonRouteParams>;
  readonly children: ReactNode;
}) {
  const season = parseSeasonParams(await params);
  if (season === null) redirect(currentSeasonHref(Date.now()));
  const t = await getTranslations('anime');
  return (
    <DiscoverSection
      title={t('season', { season: season.season, year: String(season.year) })}
      current="seasons"
    >
      <SeasonLinks season={season} />
      {children}
    </DiscoverSection>
  );
}
