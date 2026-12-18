'use client';
// « Voir plus » of long lists (UI-12, T-316). `useShowMore` cuts a list to its limit and keeps the
// expanded state (local, collapsed again on each visit). `ShowMoreButton` toggles it: « Voir plus
// (N) » / « Voir moins », `aria-expanded` and `aria-controls` on the list, the focus stays on it.
// `block` sits under a list, `inline` follows a line of text (« Studio A, Studio B, Studio C +2 »).
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useId, useState } from 'react';
import type { ComponentProps } from 'react';

import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';
import { Button } from '../../primitives/Button/Button.js';
import { collapseItems } from './show-more.js';
import type { CollapsedItems } from './show-more.js';

export type ShowMoreState<T> = CollapsedItems<T> & {
  readonly expanded: boolean;
  readonly toggle: () => void;
  /** Id to set on the list element, read by the button's `aria-controls`. */
  readonly listId: string;
};

export function useShowMore<T>(items: readonly T[], limit: number | undefined): ShowMoreState<T> {
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  return {
    ...collapseItems(items, limit, expanded),
    expanded,
    toggle: () => {
      setExpanded((value) => !value);
    },
    listId,
  };
}

/** Translated labels of the button, given by the app. */
export type ShowMoreLabels = {
  /** « Voir plus (12) », or « +12 » for the inline variant. */
  readonly more: (hiddenCount: number) => string;
  /** « Voir moins ». */
  readonly less: string;
  /** Inline variant only: read after « +12 » by screen readers (« voir tout »). */
  readonly moreHint?: string;
};

export type ShowMoreButtonProps = Omit<ComponentProps<'button'>, 'children' | 'onClick'> & {
  readonly expanded: boolean;
  readonly hiddenCount: number;
  /** Id of the list the button shows or hides. */
  readonly controls: string;
  readonly onToggle: () => void;
  readonly labels: ShowMoreLabels;
  readonly variant?: 'block' | 'inline';
};

export function ShowMoreButton({
  expanded,
  hiddenCount,
  controls,
  onToggle,
  labels,
  variant = 'block',
  className,
  ...props
}: ShowMoreButtonProps) {
  const common = {
    type: 'button' as const,
    'data-slot': 'show-more',
    'aria-expanded': expanded,
    'aria-controls': controls,
    onClick: onToggle,
  };
  if (variant === 'inline') {
    return (
      <button
        {...common}
        className={cn(
          'relative cursor-pointer rounded-sm text-small text-brand-text touch-target hover:underline',
          focusRing,
          className,
        )}
        {...props}
      >
        {expanded ? (
          labels.less
        ) : (
          <>
            {labels.more(hiddenCount)}
            {labels.moreHint === undefined ? null : (
              <span className="sr-only"> {labels.moreHint}</span>
            )}
          </>
        )}
      </button>
    );
  }
  return (
    <Button
      {...common}
      variant="ghost"
      size="sm"
      className={cn('self-start', className)}
      {...props}
    >
      {expanded ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
      {expanded ? labels.less : labels.more(hiddenCount)}
    </Button>
  );
}
