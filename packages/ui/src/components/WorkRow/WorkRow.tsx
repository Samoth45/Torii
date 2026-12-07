// Compact row of a list entry (UI-08, density `compact`, design/components/WorkRow): thumbnail,
// titles (one line each), status, score, progress with a discreet +1. Hovered row `surface-2`,
// row open in the side panel `brand-soft`. Mobile: status and score move under the title.
// Presentational: the caller passes translated labels and formatted text (« ch. 214 / ? »).
import type { Status } from '@torii/shared';
import type { ComponentProps } from 'react';

import { renderOpenTarget } from '../../lib/open-target.js';
import type { OpenTarget } from '../../lib/open-target.js';
import { cn } from '../../lib/utils.js';
import { Button } from '../../primitives/Button/Button.js';
import { Skeleton } from '../../primitives/Skeleton/Skeleton.js';
import { CoverImage } from '../CoverImage/CoverImage.js';
import { StatusBadge } from '../StatusBadge/StatusBadge.js';
import type { MediaType, StatusLabels } from '../StatusBadge/StatusBadge.js';
import { WorkTitle } from '../WorkTitle/WorkTitle.js';
import type { Locale, WorkTitles } from '../WorkTitle/work-title.js';

export type WorkRowProps = Omit<ComponentProps<'li'>, 'children'> & {
  readonly titles: WorkTitles;
  readonly locale: Locale;
  readonly mediaType: MediaType;
  readonly coverUrl: string | null | undefined;
  readonly status: Status;
  readonly statusLabels: StatusLabels;
  /** Formatted score, « — » when none. */
  readonly scoreLabel: string;
  /** Formatted progress, « 12 / 25 » or « ch. 214 / ? » when the total is unknown. */
  readonly progressLabel: string;
  /** The accessible name is « +1 » then `label` (« Épisode suivant »), so it contains the visible text. */
  readonly increment?: { readonly onIncrement: () => void; readonly label: string } | undefined;
  /** Row open in the side panel (UI-07). */
  readonly selected?: boolean;
  readonly open?: OpenTarget;
};

const statusColumn = 'md:w-30 md:shrink-0';
const scoreColumn = 'md:w-18 md:shrink-0';
const progressColumn = 'flex shrink-0 items-center justify-end gap-2 md:w-30 md:justify-start';

export function WorkRow({
  titles,
  locale,
  mediaType,
  coverUrl,
  status,
  statusLabels,
  scoreLabel,
  progressLabel,
  increment,
  selected = false,
  open,
  className,
  ...props
}: WorkRowProps) {
  return (
    <li
      data-slot="work-row"
      data-selected={selected ? '' : undefined}
      className={cn(
        'relative flex items-center gap-3 px-3 py-2 md:gap-4 md:px-4',
        selected ? 'bg-brand-soft' : 'hover:bg-surface-2',
        className,
      )}
      {...props}
    >
      <CoverImage src={coverUrl} size="thumbnail" />
      {/* Mobile: status and score under the titles. From md, `contents` makes them columns. */}
      <div className="flex min-w-0 flex-1 flex-col gap-1 md:contents">
        <WorkTitle
          titles={titles}
          locale={locale}
          layout="row"
          className="md:flex-1"
          renderMain={(main) => renderOpenTarget(open, main, selected)}
        />
        <div className="flex items-center gap-3 md:contents">
          <div className={cn('flex', statusColumn)}>
            <StatusBadge
              status={status}
              mediaType={mediaType}
              labels={statusLabels}
              variant="bare"
            />
          </div>
          <span className={cn('text-caption text-text-muted md:text-body', scoreColumn)}>
            {scoreLabel}
          </span>
        </div>
      </div>
      <div className={progressColumn}>
        <span className="text-small whitespace-nowrap text-text-muted">{progressLabel}</span>
        {increment === undefined ? null : (
          <Button
            variant="secondary"
            size="sm"
            onClick={increment.onIncrement}
            className="z-10 h-6 bg-transparent px-2 text-caption hover:border-brand-text hover:bg-transparent hover:text-brand-text"
          >
            +1<span className="sr-only"> {increment.label}</span>
          </Button>
        )}
      </div>
    </li>
  );
}

/** Column labels of the header, shown from md (sorting comes with the list page). */
export type WorkRowListColumns = {
  readonly title: string;
  readonly status: string;
  readonly score: string;
  readonly progress: string;
};

export type WorkRowListProps = ComponentProps<'div'> & {
  /** Accessible name of the list. */
  readonly label: string;
  readonly columns?: WorkRowListColumns;
};

/** Container of compact rows: `surface-1`, `border`, `radius-lg`, separators between rows. */
export function WorkRowList({ label, columns, children, className, ...props }: WorkRowListProps) {
  return (
    <div
      data-slot="work-row-list"
      className={cn(
        'w-full overflow-hidden rounded-lg border border-border bg-surface-1',
        className,
      )}
      {...props}
    >
      {columns === undefined ? null : (
        <div
          aria-hidden
          className="hidden items-center gap-4 bg-bg px-4 py-2 text-caption text-text-subtle md:flex"
        >
          <span className="w-8 shrink-0" />
          <span className="min-w-0 flex-1">{columns.title}</span>
          <span className="w-30 shrink-0">{columns.status}</span>
          <span className="w-18 shrink-0">{columns.score}</span>
          <span className="w-30 shrink-0">{columns.progress}</span>
        </div>
      )}
      <ul role="list" aria-label={label} className="divide-y divide-border">
        {children}
      </ul>
    </div>
  );
}

/** Loading state of a row. */
export function WorkRowSkeleton({ className, ...props }: ComponentProps<'li'>) {
  return (
    <li
      data-slot="work-row-skeleton"
      className={cn('flex items-center gap-3 px-3 py-2 md:gap-4 md:px-4', className)}
      {...props}
    >
      <Skeleton className="aspect-(--cover-ratio) w-8 rounded-sm" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Skeleton className="h-3.5 w-3/5 rounded-sm" />
        <Skeleton className="h-3 w-2/5 rounded-sm" />
      </div>
      <Skeleton className="h-3.5 w-12 rounded-sm" />
    </li>
  );
}
