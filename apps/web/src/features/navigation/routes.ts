// Routes of the main navigation (UI-03), of the legal pages in the footer (LEG-05) and of the
// search (UI-04), from specs 7.1. URLs are English and do not depend on the locale (D-24).
import { seasonAt } from '@torii/domain';
import type { AnimeSeason } from '@torii/domain';
import type { MainNavKey } from '@torii/ui';

export const navRoutes = {
  home: '/',
  discover: '/discover',
  list: '/list',
  stats: '/stats',
} as const satisfies Record<MainNavKey, string>;

/** Legal pages (T-901), linked from every page. Order of the footer. */
export const legalRoutes = {
  notice: '/legal/notice',
  privacy: '/legal/privacy',
  terms: '/legal/terms',
  sources: '/sources',
} as const;

export type LegalPage = keyof typeof legalRoutes;

/** The entry of the main navigation the page belongs to: the route or one of its sub-pages. */
export function currentNavKey(pathname: string): MainNavKey | undefined {
  if (pathname === navRoutes.home) return 'home';
  const keys = Object.keys(navRoutes) as MainNavKey[];
  return keys.find((key) => {
    const route = navRoutes[key];
    return route !== '/' && (pathname === route || pathname.startsWith(`${route}/`));
  });
}

/** The search page with the query (`/discover?q=…`, DISC-01). */
export function searchHref(query: string): string {
  return `${navRoutes.discover}?${new URLSearchParams({ q: query }).toString()}`;
}

/** Works of a MangaDex author or artist (`/authors/[mangadexId]`, CAT-05, T-321). */
export function authorHref(mangadexAuthorId: string): string {
  return `/authors/${mangadexAuthorId}`;
}

/** Works of a studio (`/studios/[slug]`, CAT-05): the slug is its normalized name (4.3). */
export function studioHref(slug: string): string {
  return `/studios/${encodeURIComponent(slug)}`;
}

/** A season of the anime catalog (`/discover/seasons/2026/fall`, DISC-03). */
export function seasonHref({ year, season }: AnimeSeason): string {
  return `${navRoutes.discover}/seasons/${String(year)}/${season}`;
}

/** The season of the given instant, the default of the season view (DISC-03 CA1). */
export function currentSeasonHref(now: number): string {
  return seasonHref(seasonAt(now));
}

export type RankingType = 'anime' | 'manga';

/** Rankings (DISC-04, DISC-05). */
export function rankingHref(type: RankingType): string {
  return `${navRoutes.discover}/rankings/${type}`;
}

/** Popular works (DISC-06). */
export const popularHref = `${navRoutes.discover}/popular`;

/** Pages of « Découvrir », in the order of their links (UI-03). */
export const discoverPages = ['search', 'seasons', 'rankings', 'popular'] as const;
export type DiscoverPage = (typeof discoverPages)[number];

/** Where each link leads: the filters of a page are never carried to another one. */
export function discoverPageHref(page: DiscoverPage, now: number): string {
  switch (page) {
    case 'search':
      return navRoutes.discover;
    case 'seasons':
      return currentSeasonHref(now);
    case 'rankings':
      return rankingHref('anime');
    case 'popular':
      return popularHref;
  }
}
