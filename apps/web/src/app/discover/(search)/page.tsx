// Discover page (specs 7.1, T-311): Server Component. The search is the URL: the server reads the
// results and the tag groups of the menus (`GET /tags`, cached 300 s), the view navigates to the
// next URL on every change. API down or answer out of shape: the error state (`error.tsx`).
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { getTagGroups, searchCatalog } from '../../../features/catalog/catalog-api';
import { parseDiscoverParams } from '../../../features/discover/discover-params';
import type { SearchParams } from '../../../features/discover/discover-params';
import { DiscoverView } from '../../../features/discover/discover-view';

type Props = { readonly searchParams: Promise<SearchParams> };

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations('discover');
  return { title: t('title') };
};

export default async function DiscoverPage({ searchParams }: Props) {
  const state = parseDiscoverParams(await searchParams);
  // Tag keys of the dataset follow the MangaDex names (T-313): « Tout » uses the dataset list.
  const [results, tagGroups] = await Promise.all([
    searchCatalog(state),
    getTagGroups(state.type === 'manga' ? 'mangadex' : 'anime_dataset'),
  ]);
  if (!results.ok) throw new Error(results.error);
  return (
    <DiscoverView
      state={state}
      results={results.value}
      tagGroups={tagGroups.ok ? tagGroups.value : null}
    />
  );
}
