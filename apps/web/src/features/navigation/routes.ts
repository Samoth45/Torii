// Routes of the main navigation (UI-03), of the legal pages in the footer (LEG-05) and of the
// search (UI-04), from specs 7.1. URLs are English and do not depend on the locale (D-24).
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

/** Works of a MangaDex author or artist (`/authors/[mangadexId]`, CAT-05, page of T-313). */
export function authorHref(mangadexAuthorId: string): string {
  return `/authors/${mangadexAuthorId}`;
}
