// Status of a list entry (LIST-02, UI-02, D-19, design/components/StatusBadge): a color dot, or the
// Lucide `repeat` icon for `repeating`, followed by the label. The mark is decorative: the label,
// in `text` for contrast in both themes, carries the status. `repeating` shares the color of
// `current`, so the icon and the label tell them apart. Dropped is grey, never red.
// Presentational: the caller passes the translated labels of both media types.
import type { Status } from '@torii/shared';
import { Repeat } from 'lucide-react';
import type { ComponentProps } from 'react';

import { cn } from '../../lib/utils.js';

/** Glossary `media type`. */
export type MediaType = 'anime' | 'manga';

/**
 * Translated labels per media type: « En revisionnage » (anime) and « En relecture » (manga),
 * « Watching » / « Reading » in English (apps/web catalogs `status.anime.*`, `status.manga.*`).
 */
export type StatusLabels = Readonly<Record<MediaType, Readonly<Record<Status, string>>>>;

export type StatusBadgeProps = Omit<ComponentProps<'span'>, 'children'> & {
  readonly status: Status;
  readonly mediaType: MediaType;
  readonly labels: StatusLabels;
  /** `filled` on covers and in the edit panel, `bare` in compact rows and tables. */
  readonly variant?: 'filled' | 'bare';
};

// Literal classes: Tailwind only sees full class names.
const dotColor = {
  current: 'bg-status-current',
  completed: 'bg-status-completed',
  paused: 'bg-status-paused',
  dropped: 'bg-status-dropped',
  planning: 'bg-status-planning',
} as const satisfies Record<Exclude<Status, 'repeating'>, string>;

export function StatusBadge({
  status,
  mediaType,
  labels,
  variant = 'filled',
  className,
  ...props
}: StatusBadgeProps) {
  return (
    <span
      data-slot="status-badge"
      data-status={status}
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-1.5 text-caption whitespace-nowrap text-text',
        variant === 'filled' && 'h-6 rounded-sm bg-surface-2 px-2',
        className,
      )}
      {...props}
    >
      {status === 'repeating' ? (
        <Repeat aria-hidden className="size-3 shrink-0 text-status-repeating" strokeWidth={2.25} />
      ) : (
        <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dotColor[status])} />
      )}
      {labels[mediaType][status]}
    </span>
  );
}
