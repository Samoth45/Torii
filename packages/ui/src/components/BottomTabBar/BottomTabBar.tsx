// Tab bar at the bottom of the screen, below `breakpoint-md` only (UI-03,
// design/components/BottomTabBar): the four entries of the main navigation within thumb reach.
// Lucide icon 22 px + 11 px label; active tab in `brand-text`, the others in `text-muted`. Each tab
// takes a quarter of the width (touch target ≥ 40 px). Above the bottom safe area of the device.
// Presentational: the caller passes the items and the current page.
import type { ComponentProps } from 'react';

import { focusRing } from '../../lib/focus.js';
import { navIcons } from '../../lib/nav.js';
import type { LinkComponent, MainNavKey, NavItem } from '../../lib/nav.js';
import { cn } from '../../lib/utils.js';

export type BottomTabBarProps = Omit<ComponentProps<'nav'>, 'children'> & {
  readonly items: readonly NavItem[];
  readonly current?: MainNavKey | undefined;
  /** Accessible name of the navigation landmark (« Navigation principale »). */
  readonly label: string;
  readonly linkComponent?: LinkComponent;
};

export function BottomTabBar({
  items,
  current,
  label,
  linkComponent: Link = 'a',
  className,
  ...props
}: BottomTabBarProps) {
  return (
    <nav
      data-slot="bottom-tab-bar"
      aria-label={label}
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 bg-surface-1 pb-safe-bottom md:hidden',
        className,
      )}
      {...props}
    >
      {/* The border is inside `tabbar-height`: the room the page leaves (`pb-tabbar`) is exact. */}
      <ul className="grid h-(--tabbar-height) grid-cols-4 border-t border-border">
        {items.map((item) => {
          const active = item.key === current;
          const Icon = navIcons[item.key];
          return (
            <li key={item.key} className="flex">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex flex-1 flex-col items-center justify-center gap-1 rounded-md text-overline normal-case',
                  active ? 'text-brand-text' : 'text-text-muted hover:text-text',
                  focusRing,
                  'focus-visible:-outline-offset-2',
                )}
              >
                <Icon aria-hidden className="size-5.5" strokeWidth={1.75} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
