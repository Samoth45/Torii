// State of the local-first sync (SYNC-02 CA2, specs 5.3, design/components/SyncIndicator), in the top
// bar of a signed-in account: up to date (`status-completed` dot), syncing with the number of
// pending operations (`status-paused`), offline with that number (`status-dropped` ring), error
// (`danger`, a button when the caller offers a retry or the details). The dot is decorative: the
// label carries the state, and stays the accessible name below md where only the dot shows.
// A polite live region, so a change of state is announced.
// Presentational: the caller passes the state, the queue size (Dexie) and the translated labels.
import type { SyncState } from '@torii/shared';
import type { ComponentProps } from 'react';

import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';

/** Whole translated messages: the pending ones take the queue size (plural in the catalog). */
export type SyncIndicatorLabels = {
  readonly synced: string;
  readonly pending: (count: number) => string;
  readonly offline: (count: number) => string;
  readonly error: string;
};

export type SyncIndicatorProps = Omit<ComponentProps<'span'>, 'children'> & {
  readonly state: SyncState;
  /** Operations waiting in the local queue. */
  readonly pendingCount: number;
  readonly labels: SyncIndicatorLabels;
  /** Error only: makes the indicator a button (retry or details). */
  readonly onErrorClick?: () => void;
};

// Literal classes: Tailwind only sees full class names.
const dotStyle = {
  synced: 'bg-status-completed',
  pending: 'bg-status-paused',
  offline: 'border-2 border-status-dropped',
  error: 'bg-danger',
} as const satisfies Record<SyncState, string>;

function labelOf(state: SyncState, pendingCount: number, labels: SyncIndicatorLabels): string {
  switch (state) {
    case 'synced':
      return labels.synced;
    case 'pending':
      return labels.pending(pendingCount);
    case 'offline':
      return labels.offline(pendingCount);
    case 'error':
      return labels.error;
  }
}

export function SyncIndicator({
  state,
  pendingCount,
  labels,
  onErrorClick,
  className,
  ...props
}: SyncIndicatorProps) {
  const label = labelOf(state, pendingCount, labels);
  const pill = cn(
    'inline-flex h-7 items-center gap-2 rounded-full border bg-surface-1 px-2.5 text-caption whitespace-nowrap md:px-3',
    state === 'error' ? 'border-danger text-danger' : 'border-border text-text-muted',
  );
  const content = (
    <>
      <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dotStyle[state])} />
      <span className="sr-only md:not-sr-only">{label}</span>
    </>
  );
  return (
    <span
      role="status"
      data-slot="sync-indicator"
      data-state={state}
      className={cn('inline-flex', className)}
      {...props}
    >
      {state === 'error' && onErrorClick !== undefined ? (
        <button
          type="button"
          onClick={onErrorClick}
          className={cn(pill, 'relative touch-target hover:bg-surface-2', focusRing)}
        >
          {content}
        </button>
      ) : (
        <span className={pill}>{content}</span>
      )}
    </span>
  );
}
