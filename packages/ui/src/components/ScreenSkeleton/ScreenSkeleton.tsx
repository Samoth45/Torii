// Loading skeletons of whole screens (UI-11, specs 7.3), `surface-2` placeholders shaped like the
// content: `grid` (Découvrir, saisons, classements), `rows` (Ma liste, short), `tiles` (Stats),
// `detail` (work page: header and blocks), `row` (a home row of covers). The placeholders are hidden
// from screen readers: the container is a status region whose only text is the translated `label`
// (« Chargement… », visually hidden), so it is announced.
import type { ComponentProps } from 'react';

import { cn } from '../../lib/utils.js';
import { Skeleton } from '../../primitives/Skeleton/Skeleton.js';
import { WorkCardSkeleton } from '../WorkCard/WorkCard.js';
import { WorkGrid } from '../WorkGrid/WorkGrid.js';
import { WorkRowSkeleton } from '../WorkRow/WorkRow.js';

export const screenSkeletonVariants = ['grid', 'row', 'rows', 'tiles', 'detail'] as const;
export type ScreenSkeletonVariant = (typeof screenSkeletonVariants)[number];

export type ScreenSkeletonProps = Omit<ComponentProps<'div'>, 'children'> & {
  readonly variant: ScreenSkeletonVariant;
  /** Translated name of the loading state, read by screen readers. */
  readonly label: string;
  /** Number of placeholders (cards, rows or tiles). */
  readonly count?: number;
};

const defaultCount = { grid: 12, row: 6, rows: 6, tiles: 4, detail: 3 } as const satisfies Record<
  ScreenSkeletonVariant,
  number
>;

const range = (count: number): number[] => Array.from({ length: count }, (_, index) => index);

function Placeholders({ variant, count }: { variant: ScreenSkeletonVariant; count: number }) {
  switch (variant) {
    case 'grid':
      return (
        <WorkGrid aria-hidden>
          {range(count).map((index) => (
            <WorkCardSkeleton key={index} />
          ))}
        </WorkGrid>
      );
    case 'row':
      return (
        <div aria-hidden className="flex flex-col gap-3">
          <Skeleton className="h-5 w-40 rounded-sm" />
          <div className="flex gap-3 overflow-hidden md:gap-4">
            {range(count).map((index) => (
              <WorkCardSkeleton key={index} className="w-(--cover-min) shrink-0" />
            ))}
          </div>
        </div>
      );
    case 'rows':
      return (
        <ul aria-hidden className="flex flex-col divide-y divide-border">
          {range(count).map((index) => (
            <WorkRowSkeleton key={index} />
          ))}
        </ul>
      );
    case 'tiles':
      return (
        <div aria-hidden className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {range(count).map((index) => (
            <div key={index} className="flex flex-col gap-2 rounded-lg border border-border p-4">
              <Skeleton className="h-3 w-1/2 rounded-sm" />
              <Skeleton className="h-7 w-2/3 rounded-sm" />
            </div>
          ))}
        </div>
      );
    case 'detail':
      return (
        <div aria-hidden className="flex flex-col gap-6">
          <div className="flex gap-4 md:gap-6">
            <Skeleton className="aspect-(--cover-ratio) w-28 shrink-0 md:w-48" />
            <div className="flex flex-1 flex-col gap-3 pt-2">
              <Skeleton className="h-7 w-3/4 rounded-sm" />
              <Skeleton className="h-4 w-1/2 rounded-sm" />
              <Skeleton className="h-9 w-36" />
            </div>
          </div>
          {range(count).map((index) => (
            <div key={index} className="flex max-w-(--measure-text) flex-col gap-2">
              <Skeleton className="h-5 w-32 rounded-sm" />
              <Skeleton className="h-3.5 w-full rounded-sm" />
              <Skeleton className="h-3.5 w-11/12 rounded-sm" />
              <Skeleton className="h-3.5 w-4/5 rounded-sm" />
            </div>
          ))}
        </div>
      );
  }
}

export function ScreenSkeleton({
  variant,
  label,
  count,
  className,
  ...props
}: ScreenSkeletonProps) {
  return (
    <div
      data-slot="screen-skeleton"
      data-variant={variant}
      role="status"
      className={cn('w-full', className)}
      {...props}
    >
      <span className="sr-only">{label}</span>
      <Placeholders variant={variant} count={count ?? defaultCount[variant]} />
    </div>
  );
}
