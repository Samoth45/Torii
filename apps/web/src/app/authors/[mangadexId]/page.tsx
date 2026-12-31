// Works of an author (specs 7.1, CAT-05, T-321): Server Component, order in the URL.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { getAuthor } from '../../../features/catalog/catalog-api';
import { DEFAULT_CREATOR_SORT, parseAuthorSort } from '../../../features/catalog/creator-params';
import { AuthorView } from '../../../features/catalog/creator-works-view';
import type { SearchParams } from '../../../features/discover/discover-params';

type Props = {
  readonly params: Promise<{ mangadexId: string }>;
  readonly searchParams: Promise<SearchParams>;
};

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const author = await getAuthor((await params).mangadexId, DEFAULT_CREATOR_SORT);
  return author.ok ? { title: author.value.author.name } : {};
};

export default async function AuthorPage({ params, searchParams }: Props) {
  const sort = parseAuthorSort(await searchParams);
  const author = await getAuthor((await params).mangadexId, sort);
  if (!author.ok) {
    if (author.error === 'AUTHOR_NOT_FOUND') notFound();
    throw new Error(author.error);
  }
  return <AuthorView first={author.value} sort={sort} />;
}
