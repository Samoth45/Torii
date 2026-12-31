// The studio is read above the loading boundary: an unknown one answers a real 404. In the default
// order the page reads the same answer (the fetch is memoized for the request).
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { getStudio } from '../../../features/catalog/catalog-api';
import { DEFAULT_CREATOR_SORT } from '../../../features/catalog/creator-params';

export default async function StudioLayout({
  params,
  children,
}: {
  readonly params: Promise<{ slug: string }>;
  readonly children: ReactNode;
}) {
  const studio = await getStudio((await params).slug, DEFAULT_CREATOR_SORT);
  if (!studio.ok) {
    if (studio.error === 'STUDIO_NOT_FOUND') notFound();
    throw new Error(studio.error);
  }
  return children;
}
