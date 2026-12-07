// Main navigation shared by TopBar (desktop) and BottomTabBar (mobile), UI-03: Accueil, Découvrir,
// Ma liste, Stats. The caller gives the routes and the translated labels; the icons of the tab bar
// belong to the design system (Lucide, design/components/BottomTabBar).
import { ChartNoAxesColumn, Compass, House, List } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ElementType, ReactNode } from 'react';

export const mainNavKeys = ['home', 'discover', 'list', 'stats'] as const;
export type MainNavKey = (typeof mainNavKeys)[number];

export type NavItem = {
  readonly key: MainNavKey;
  readonly href: string;
  /** Translated label (« Ma liste »). */
  readonly label: string;
};

/** The app's router link (next/link), a plain <a> by default. */
export type LinkComponent = ElementType<{
  href: string;
  className?: string;
  children?: ReactNode;
  'aria-current'?: 'page' | undefined;
  'aria-label'?: string;
}>;

export const navIcons = {
  home: House,
  discover: Compass,
  list: List,
  stats: ChartNoAxesColumn,
} as const satisfies Record<MainNavKey, LucideIcon>;
