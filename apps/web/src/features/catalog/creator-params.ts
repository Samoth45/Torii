// Studio and author pages (CAT-05, specs 7.1): their order lives in the URL only (`?sort=`), a value
// the API would refuse is dropped, and the default order is left out.
import { authorSortSchema, studioSlugSchema, studioSortSchema } from '@torii/shared';
import type { AuthorSort, StudioSort } from '@torii/shared';

import { authorHref, studioHref } from '../navigation/routes';
import type { SearchParams } from '../discover/discover-params';

export const DEFAULT_CREATOR_SORT = 'year';

const first = (value: string | readonly string[] | undefined) =>
  typeof value === 'string' ? value : value?.[0];

export const parseStudioSort = (params: SearchParams): StudioSort =>
  studioSortSchema.safeParse(first(params['sort'])).data ?? DEFAULT_CREATOR_SORT;

export const parseAuthorSort = (params: SearchParams): AuthorSort =>
  authorSortSchema.safeParse(first(params['sort'])).data ?? DEFAULT_CREATOR_SORT;

/**
 * The studio slug of a page parameter, which Next.js gives encoded. Null when it is not a slug
 * (malformed escape, empty or too long): an unknown studio, without a call.
 */
export const studioSlugOf = (param: string): string | null => {
  try {
    return studioSlugSchema.safeParse(decodeURIComponent(param)).data ?? null;
  } catch {
    return null;
  }
};

const withQuery = (path: string, sort: StudioSort | AuthorSort, page = 1): string => {
  const query = new URLSearchParams();
  if (sort !== DEFAULT_CREATOR_SORT) query.set('sort', sort);
  if (page > 1) query.set('page', String(page));
  const search = query.toString();
  return search === '' ? path : `${path}?${search}`;
};

/** The page of a studio in an order (`/studios/wit%20studio?sort=score`). */
export const studioPageHref = (slug: string, sort: StudioSort): string =>
  withQuery(studioHref(slug), sort);

/** The page of an author in an order (`/authors/{id}?sort=rating`). */
export const authorPageHref = (id: string, sort: AuthorSort): string =>
  withQuery(authorHref(id), sort);

/** `GET /api/studios/:slug` for one page of the works. */
export const studioApiPath = (slug: string, sort: StudioSort, page = 1): string =>
  withQuery(`/api/studios/${encodeURIComponent(slug)}`, sort, page);

/** `GET /api/manga/authors/:mangadexAuthorId` for one page of the works. */
export const authorApiPath = (id: string, sort: AuthorSort, page = 1): string =>
  withQuery(`/api/manga/authors/${id}`, sort, page);
