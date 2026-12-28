'use client';
// Popular works (DISC-06): anime then manga, each with the source of its order (CA1). A block whose
// source is down says so, the other one stays (NFR-RES-01). No follow count next to a manga rank.
import type { PopularAnime, PopularManga } from '@torii/shared';
import { WorkGrid } from '@torii/ui';
import { useFormatter, useTranslations } from 'next-intl';

import { CatalogCard } from '../catalog/catalog-card';
import { OfflineGate } from '../network/offline-gate';

export type PopularViewProps = {
  /** Null when the block could not be read. */
  readonly anime: PopularAnime | null;
  readonly manga: PopularManga | null;
};

function PopularBlock({
  type,
  block,
  order,
}: {
  readonly type: 'anime' | 'manga';
  readonly block: PopularAnime | PopularManga | null;
  /** What the order is, with its source. */
  readonly order: string;
}) {
  const t = useTranslations('discover');
  const headingId = `popular-${type}`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id={headingId} className="text-h2 text-text">
          {t(`results.${type}`)}
        </h2>
        <p className="text-small text-text-muted">{order}</p>
      </div>
      {block === null ? (
        <p role="status" className="text-body text-text-muted">
          {t(type === 'manga' ? 'results.mangaUnavailable' : 'popular.animeUnavailable')}
        </p>
      ) : block.results.length === 0 ? (
        <p className="text-body text-text-muted">{t('popular.empty')}</p>
      ) : (
        <WorkGrid aria-labelledby={headingId}>
          {block.results.map((work) => (
            <CatalogCard
              key={work.id}
              work={work}
              rank={work.rank}
              score={'score' in work ? work.score : work.rating}
            />
          ))}
        </WorkGrid>
      )}
    </section>
  );
}

export function PopularView({ anime, manga }: PopularViewProps) {
  const t = useTranslations('discover.popular');
  const tAnime = useTranslations('anime');
  const format = useFormatter();
  const seasons = (anime?.seasons ?? []).map(({ year, season }) =>
    tAnime('season', { season, year: String(year) }),
  );
  return (
    <OfflineGate>
      <div className="flex flex-col gap-10">
        <PopularBlock
          type="anime"
          block={anime}
          order={
            seasons.length === 0
              ? t('animeOrder')
              : t('animeOrderSeasons', { seasons: format.list(seasons) })
          }
        />
        <PopularBlock type="manga" block={manga} order={t('mangaOrder')} />
      </div>
    </OfflineGate>
  );
}
