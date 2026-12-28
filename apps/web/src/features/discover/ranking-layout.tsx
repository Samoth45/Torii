// Frame of the two rankings (DISC-04, DISC-05): title, links of « Découvrir », then the choice
// between the anime ranking and the manga ranking, two pages.
import { SectionNav } from '@torii/ui';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { rankingHref } from '../navigation/routes';
import type { RankingType } from '../navigation/routes';
import { DiscoverSection } from './discover-section';

const TYPES = ['anime', 'manga'] as const satisfies readonly RankingType[];

export async function RankingSection({
  type,
  children,
}: {
  readonly type: RankingType;
  readonly children: ReactNode;
}) {
  const t = await getTranslations('discover');
  return (
    <DiscoverSection title={t('rankings.title')} current="rankings">
      <SectionNav
        variant="segmented"
        label={t('type.label')}
        current={type}
        items={TYPES.map((value) => ({
          key: value,
          href: rankingHref(value),
          label: t('type.value', { type: value }),
        }))}
        linkComponent={Link}
      />
      {children}
    </DiscoverSection>
  );
}
