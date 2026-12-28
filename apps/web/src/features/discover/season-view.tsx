'use client';
// Works of a season (DISC-03, T-312): one section per format, each cut to its first works with
// « Voir plus » (UI-12). The whole season comes in one answer: nothing more is read.
import type { WorkSummary } from '@torii/shared';
import { EmptyState, ShowMoreButton, WorkGrid, useShowMore } from '@torii/ui';
import { useTranslations } from 'next-intl';

import { CatalogCard } from '../catalog/catalog-card';
import { LIST_LIMITS } from '../catalog/list-limits';
import { useShowMoreLabels } from '../catalog/work-sections';
import { OfflineGate } from '../network/offline-gate';
import { groupByFormat } from './season-groups';
import type { FormatGroup } from './season-groups';

function FormatSection({ format, works }: FormatGroup<WorkSummary>) {
  const t = useTranslations('discover.seasons');
  const labels = useShowMoreLabels();
  const list = useShowMore(works, LIST_LIMITS.seasonWorks);
  const headingId = `season-${format}`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 id={headingId} className="text-h2 text-text">
          {t('group', { format })}
        </h2>
        <span className="text-small text-text-subtle">{t('count', { count: works.length })}</span>
      </div>
      <WorkGrid id={list.listId} aria-labelledby={headingId}>
        {list.visible.map((work) => (
          <CatalogCard key={work.id} work={work} />
        ))}
      </WorkGrid>
      {list.collapsible ? (
        <ShowMoreButton
          expanded={list.expanded}
          hiddenCount={list.hiddenCount}
          controls={list.listId}
          onToggle={list.toggle}
          labels={labels}
          className="self-center"
        />
      ) : null}
    </section>
  );
}

export function SeasonView({ works }: { readonly works: readonly WorkSummary[] }) {
  const t = useTranslations('discover.seasons');
  return (
    <OfflineGate>
      {works.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <div className="flex flex-col gap-10">
          {groupByFormat(works).map((group) => (
            <FormatSection key={group.format} {...group} />
          ))}
        </div>
      )}
    </OfflineGate>
  );
}
