// How a work card or row opens (WorkCard, WorkRow): a link to the work page, or a button that opens
// the edit panel in « Ma liste » (UI-07). The element covers the whole card or row with an `after`
// layer, so the click works anywhere while the accessible name stays the main title. Controls
// placed above it (+1) are `relative z-10`. `.ts` with createElement: not a component of its own.
import { createElement } from 'react';
import type { ElementType, ReactNode } from 'react';

import { focusRing } from './focus.js';
import { cn } from './utils.js';

export type OpenTarget =
  | {
      readonly href: string;
      /** The app's router link (next/link), a plain <a> by default. */
      readonly linkComponent?: ElementType<{
        href: string;
        className?: string;
        children?: ReactNode;
      }>;
    }
  | { readonly onOpen: () => void };

const stretched = "cursor-pointer rounded-sm after:absolute after:inset-0 after:content-['']";

/** The main title, wrapped in the element that opens the work (or plain without a target). */
export function renderOpenTarget(
  target: OpenTarget | undefined,
  main: string,
  current?: boolean,
): ReactNode {
  if (target === undefined) return main;
  if ('href' in target) {
    return createElement(
      target.linkComponent ?? 'a',
      { href: target.href, className: cn(stretched, focusRing) },
      main,
    );
  }
  return createElement(
    'button',
    {
      type: 'button',
      onClick: target.onOpen,
      'aria-current': current === true ? 'true' : undefined,
      className: cn(stretched, 'text-left', focusRing),
    },
    main,
  );
}
