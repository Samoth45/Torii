// « Voir plus » of a paged list (4.3): the pages after the one the server rendered, read by the
// browser through the `/api` proxy (D-02) and appended. Nothing is read before the first click.
import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';

const FIRST_EXTRA_PAGE = 2;

export type MorePagesOptions<T> = {
  /** Identifies the list: another search or ranking starts over. */
  readonly key: readonly string[];
  readonly fetchPage: (page: number, signal: AbortSignal) => Promise<T>;
  readonly maxPage: number;
};

export const useMorePages = <T extends { readonly hasMore: boolean }>({
  key,
  fetchPage,
  maxPage,
}: MorePagesOptions<T>) => {
  // The list whose next pages were asked for: a click on one list never reads another one.
  const listKey = key.join(' ');
  const [requested, setRequested] = useState<string | null>(null);
  const query = useInfiniteQuery({
    queryKey: ['catalog', ...key],
    queryFn: async ({ pageParam, signal }) => fetchPage(pageParam, signal),
    initialPageParam: FIRST_EXTRA_PAGE,
    getNextPageParam: (last, pages) => {
      const next = FIRST_EXTRA_PAGE + pages.length;
      return last.hasMore && next <= maxPage ? next : undefined;
    },
    enabled: requested === listKey,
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
      if (query.isError) void query.refetch();
      else if (query.data === undefined) setRequested(listKey);
      else void query.fetchNextPage();
    },
  };
};
