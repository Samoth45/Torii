// Card of a work in the cover grids (UI-05, LANG-02, CAT-03, design/components/WorkCard): cover,
// titles, caller-formatted metadata. In the user's list: status badge on the cover, 3 px progress
// bar, +1 button. The card opens the work page (or the edit panel in « Ma liste », UI-07).
// Presentational: the caller passes translated labels and formatted text.
import type { Status } from '@torii/shared';
import type { ComponentProps } from 'react';

import { renderOpenTarget } from '../../lib/open-target.js';
import type { OpenTarget } from '../../lib/open-target.js';
import { cn } from '../../lib/utils.js';
import { Badge } from '../../primitives/Badge/Badge.js';
import { Button } from '../../primitives/Button/Button.js';
import { Skeleton } from '../../primitives/Skeleton/Skeleton.js';
import { CoverImage } from '../CoverImage/CoverImage.js';
import { StatusBadge } from '../StatusBadge/StatusBadge.js';
import type { MediaType, StatusLabels } from '../StatusBadge/StatusBadge.js';
import { WorkTitle } from '../WorkTitle/WorkTitle.js';
import type { Locale, WorkTitles } from '../WorkTitle/work-title.js';

/** The user's entry for the work, when it is in their list. */
export type WorkCardEntry = {
  readonly status: Status;
  readonly progress: number;
  /** Episodes or chapters; null when unknown (no bar). */
  readonly total: number | null;
  readonly statusLabels: StatusLabels;
};

export type WorkCardProps = Omit<ComponentProps<'article'>, 'children'> & {
  readonly titles: WorkTitles;
  readonly locale: Locale;
  readonly mediaType: MediaType;
  readonly coverUrl: string | null | undefined;
  /** Formatted by the caller, e.g. « 12 / 25 ép. · TV · 2013 ». */
  readonly meta?: string;
  /** Place in a ranking, formatted by the caller (« 1 », DISC-04): shown on the cover. */
  readonly rank?: string;
  readonly entry?: WorkCardEntry;
  /** +1 for works in progress: writes locally first (Dexie), then syncs. */
  /** The accessible name is « +1 » then `label` (« Épisode suivant »), so it contains the visible text. */
  readonly increment?: { readonly onIncrement: () => void; readonly label: string } | undefined;
  readonly open?: OpenTarget;
};

export function WorkCard({
  titles,
  locale,
  mediaType,
  coverUrl,
  meta,
  rank,
  entry,
  increment,
  open,
  className,
  ...props
}: WorkCardProps) {
  const ratio =
    entry !== undefined && entry.total !== null && entry.total > 0
      ? Math.min(1, Math.max(0, entry.progress / entry.total))
      : null;

  return (
    <article
      data-slot="work-card"
      className={cn('relative flex min-w-0 flex-col gap-2', className)}
      {...props}
    >
      <div className="relative">
        <CoverImage src={coverUrl} />
        {entry === undefined ? null : (
          <StatusBadge
            status={entry.status}
            mediaType={mediaType}
            labels={entry.statusLabels}
            className="absolute top-2 left-2 bg-surface-1"
          />
        )}
        {rank === undefined ? null : (
          <Badge
            variant="secondary"
            data-slot="work-card-rank"
            className="absolute bottom-2 left-2 min-w-7 border-border-strong text-body-strong tabular-nums"
          >
            {rank}
          </Badge>
        )}
        {ratio === null ? null : (
          <div
            aria-hidden
            data-slot="work-card-progress"
            className="absolute inset-x-px bottom-px h-0.75 overflow-hidden rounded-b-md bg-overlay"
          >
            <div className="h-full bg-brand" style={{ width: `${String(ratio * 100)}%` }} />
          </div>
        )}
        {increment === undefined ? null : (
          <Button
            size="sm"
            onClick={increment.onIncrement}
            className="absolute right-2 bottom-2 z-10"
          >
            +1<span className="sr-only"> {increment.label}</span>
          </Button>
        )}
      </div>
      <WorkTitle
        titles={titles}
        locale={locale}
        renderMain={(main) => renderOpenTarget(open, main)}
      />
      {meta === undefined ? null : <p className="text-caption text-text-subtle">{meta}</p>}
    </article>
  );
}

/** Loading state of a card (design system: `surface-2` placeholders). */
export function WorkCardSkeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="work-card-skeleton"
      className={cn('flex min-w-0 flex-col gap-2', className)}
      {...props}
    >
      <Skeleton className="aspect-(--cover-ratio) w-full" />
      <Skeleton className="h-3.5 w-4/5 rounded-sm" />
      <Skeleton className="h-3 w-1/2 rounded-sm" />
    </div>
  );
}
