// Top bar of every page (UI-03, design/components/TopBar): logo (link to home), main navigation,
// search always visible, then the caller's actions on the right (sync indicator, account menu,
// theme). Below `breakpoint-md` the logo becomes the symbol alone, the navigation moves to the
// BottomTabBar and the search becomes an icon (SearchField).
// Presentational: the caller passes the items, the current page, the search and the actions.
import type { ComponentProps, ReactNode } from 'react';

import { focusRing } from '../../lib/focus.js';
import type { LinkComponent, MainNavKey, NavItem } from '../../lib/nav.js';
import { cn } from '../../lib/utils.js';
import { Logo } from '../Logo/Logo.js';

export type TopBarProps = Omit<ComponentProps<'header'>, 'children'> & {
  readonly items: readonly NavItem[];
  /** The page the user is on, if it is one of the items. */
  readonly current?: MainNavKey | undefined;
  readonly homeHref: string;
  /** Accessible name of the logo link (« Torii, accueil »). */
  readonly homeLabel: string;
  /** Accessible name of the navigation landmark (« Navigation principale »). */
  readonly navLabel: string;
  /** The SearchField. */
  readonly search?: ReactNode;
  /** Right side: SyncIndicator, account menu, ThemeToggle… */
  readonly actions?: ReactNode;
  readonly linkComponent?: LinkComponent;
};

export function TopBar({
  items,
  current,
  homeHref,
  homeLabel,
  navLabel,
  search,
  actions,
  linkComponent: Link = 'a',
  className,
  ...props
}: TopBarProps) {
  return (
    <header
      data-slot="top-bar"
      className={cn(
        'sticky top-0 z-40 flex h-(--topbar-height) items-center gap-3 border-b border-border bg-surface-1 px-4 md:gap-6 md:px-8',
        className,
      )}
      {...props}
    >
      <Link
        href={homeHref}
        aria-label={homeLabel}
        className={cn('relative shrink-0 rounded-md touch-target', focusRing)}
      >
        <Logo variant="mark" className="md:hidden" />
        <Logo variant="lockup" className="hidden md:inline-flex" />
      </Link>
      <nav aria-label={navLabel} className="hidden md:block">
        <ul className="flex gap-1">
          {items.map((item) => {
            const active = item.key === current;
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'block rounded-md px-3 py-1.5 text-body-strong whitespace-nowrap transition-colors',
                    active
                      ? 'bg-brand-soft text-brand-text'
                      : 'text-text-muted hover:bg-surface-2 hover:text-text',
                    focusRing,
                  )}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="ml-auto flex min-w-0 items-center gap-2 md:ml-0 md:max-w-lg md:flex-1">
        {search}
      </div>
      {actions === undefined ? null : (
        <div className="flex shrink-0 items-center gap-2 md:ml-auto md:gap-3">{actions}</div>
      )}
    </header>
  );
}
