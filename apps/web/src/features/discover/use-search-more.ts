// « Voir plus » of one block of the Discover page (4.3, T-306): the next pages of the same search
// for this media type only, appended under the first page the server rendered.
import { SEARCH_MAX_PAGE, catalogSearchResponseSchema } from '@torii/shared';
import type { SearchBlock } from '@torii/shared';

import { searchApiPath } from './discover-params';
import type { DiscoverState } from './discover-params';
import { useMorePages } from './use-more-pages';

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

export const useSearchMore = (state: DiscoverState, type: 'anime' | 'manga') =>
  useMorePages<SearchBlock>({
    key: ['search', type, searchApiPath(state, { type })],
    fetchPage: (page, signal) => fetchBlock(searchApiPath(state, { type, page }), type, signal),
    maxPage: SEARCH_MAX_PAGE,
  });
