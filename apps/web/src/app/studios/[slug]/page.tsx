// Works of a studio (specs 7.1, CAT-05, T-321): Server Component, order in the URL.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { getStudio } from '../../../features/catalog/catalog-api';
import { DEFAULT_CREATOR_SORT, parseStudioSort } from '../../../features/catalog/creator-params';
import { StudioView } from '../../../features/catalog/creator-works-view';
import type { SearchParams } from '../../../features/discover/discover-params';

type Props = {
  readonly params: Promise<{ slug: string }>;
  readonly searchParams: Promise<SearchParams>;
};

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const studio = await getStudio((await params).slug, DEFAULT_CREATOR_SORT);
  return studio.ok ? { title: studio.value.studio.name } : {};
};

export default async function StudioPage({ params, searchParams }: Props) {
  const sort = parseStudioSort(await searchParams);
  const studio = await getStudio((await params).slug, sort);
  if (!studio.ok) {
    if (studio.error === 'STUDIO_NOT_FOUND') notFound();
    throw new Error(studio.error);
  }
  return <StudioView first={studio.value} sort={sort} />;
}
