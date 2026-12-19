// « Voir plus » of one block of the Discover page (4.3, T-306): the next pages of the same search
// for this media type only, read by the browser through the `/api` proxy (D-02) and appended
// under the first page the server rendered. Nothing is read before the first click.
import { useInfiniteQuery } from '@tanstack/react-query';
import { SEARCH_MAX_PAGE, catalogSearchResponseSchema } from '@torii/shared';
import type { SearchBlock } from '@torii/shared';
import { useState } from 'react';

import { searchApiPath } from './discover-params';
import type { DiscoverState } from './discover-params';

const FIRST_EXTRA_PAGE = 2;

const fetchBlock = async (
  url: string,
  type: 'anime' | 'manga',
  signal: AbortSignal,
): Promise<SearchBlock> => {
  const response = await fetch(url, { signal, headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`search ${String(response.status)}`);
  const block = catalogSearchResponseSchema.parse(await response.json())[type];
  // MangaDex down on a later page: an error of this block, the pages already shown stay.
  if (block === null || ('error' in block && block.error !== undefined)) {
    throw new Error('search block unavailable');
  }
  return block;
};

export const useSearchMore = (state: DiscoverState, type: 'anime' | 'manga') => {
  const [requested, setRequested] = useState(false);
  const query = useInfiniteQuery({
    queryKey: ['catalog', 'search', type, searchApiPath(state, { type })],
    queryFn: async ({ pageParam, signal }) =>
      fetchBlock(searchApiPath(state, { type, page: pageParam }), type, signal),
    initialPageParam: FIRST_EXTRA_PAGE,
    getNextPageParam: (last, pages) => {
      const next = FIRST_EXTRA_PAGE + pages.length;
      return last.hasMore && next <= SEARCH_MAX_PAGE ? next : undefined;
    },
    enabled: requested,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  return {
    pages: query.data?.pages ?? [],
    loading: query.isFetching,
    failed: query.isError,
    /** Whether a page after the shown ones exists, given the first page's `hasMore`. */
    hasMore: (firstHasMore: boolean) =>
      query.data === undefined ? firstHasMore : query.hasNextPage,
    more: () => {
      if (!requested) setRequested(true);
      else if (query.isError) void query.refetch();
      else void query.fetchNextPage();
    },
  };
};
