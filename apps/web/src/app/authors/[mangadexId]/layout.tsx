// The author is read above the loading boundary: an unknown one answers a real 404. In the default
// order the page reads the same answer (the fetch is memoized for the request).
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { getAuthor } from '../../../features/catalog/catalog-api';
import { DEFAULT_CREATOR_SORT } from '../../../features/catalog/creator-params';

export default async function AuthorLayout({
  params,
  children,
}: {
  readonly params: Promise<{ mangadexId: string }>;
  readonly children: ReactNode;
}) {
  const author = await getAuthor((await params).mangadexId, DEFAULT_CREATOR_SORT);
  if (!author.ok) {
    if (author.error === 'AUTHOR_NOT_FOUND') notFound();
    throw new Error(author.error);
  }
  return children;
}
