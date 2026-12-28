// Links between the pages of one section, under the page title (UI-03, T-312): Recherche, Saisons,
// Classements, Populaire on « Découvrir ». Real links to real pages (`<nav>`, `aria-current="page"`),
// not ARIA tabs. `bar` underlines the current page; `segmented` looks like SegmentedControl, for a
// choice inside a page (Anime / Manga). On one line: a bar wider than the screen scrolls on its own,
// never the page (UI-10). Links are 40 px high. Presentational: translated labels from the caller.
import type { ComponentProps } from 'react';

import { focusRing } from '../../lib/focus.js';
import type { LinkComponent } from '../../lib/nav.js';
import { cn } from '../../lib/utils.js';

export type SectionNavItem = {
  readonly key: string;
  readonly href: string;
  /** Translated label (« Classements »). */
  readonly label: string;
};

export type SectionNavProps = Omit<ComponentProps<'nav'>, 'children'> & {
  readonly items: readonly SectionNavItem[];
  /** Key of the page the user is on. */
  readonly current?: string | undefined;
  /** Accessible name of the navigation landmark (« Découvrir »). */
  readonly label: string;
  readonly variant?: 'bar' | 'segmented';
  readonly linkComponent?: LinkComponent;
};

const listClass = {
  bar: 'flex w-full border-b border-border md:gap-2',
  segmented:
    'grid w-full auto-cols-fr grid-flow-col rounded-lg border border-border-strong bg-surface-1 p-0.5 md:w-fit',
} as const;

const linkClass = {
  bar: 'h-10 border-b-2 px-2 text-small md:px-3 md:text-body',
  segmented: 'h-10 rounded-md px-4 text-body md:h-9',
} as const;

const stateClass = {
  bar: {
    active: 'border-brand text-brand-text',
    idle: 'border-transparent text-text-muted hover:text-text',
  },
  segmented: {
    active: 'bg-brand-soft text-brand-text',
    idle: 'text-text hover:bg-surface-2',
  },
} as const;

export function SectionNav({
  items,
  current,
  label,
  variant = 'bar',
  linkComponent: Link = 'a',
  className,
  ...props
}: SectionNavProps) {
  return (
    <nav
      data-slot="section-nav"
      aria-label={label}
      className={cn('max-w-full overflow-x-auto', className)}
      {...props}
    >
      <ul role="list" className={listClass[variant]}>
        {items.map((item) => {
          const active = item.key === current;
          return (
            <li key={item.key} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center justify-center whitespace-nowrap transition-colors',
                  linkClass[variant],
                  active ? stateClass[variant].active : stateClass[variant].idle,
                  focusRing,
                  // Drawn inside the link: the scrolling bar would cut an outer ring.
                  'focus-visible:-outline-offset-2',
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
