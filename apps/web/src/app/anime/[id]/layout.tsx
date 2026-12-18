// State of the work before anything is streamed (specs 4.3): the layout runs above the loading
// boundary of the page, so an unknown work answers 404 and a merged one a real 308 to its target.
// In the page, behind `loading.tsx`, they would only be client-side redirects with a 200.
// The page reads the same answer: the fetch is memoized for the request.
import { notFound, permanentRedirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { getAnimeDetails } from '../../../features/catalog/catalog-api';

export default async function AnimeLayout({
  params,
  children,
}: {
  readonly params: Promise<{ id: string }>;
  readonly children: ReactNode;
}) {
  const { id } = await params;
  const details = await getAnimeDetails(id);
  if (!details.ok) {
    if (details.error === 'WORK_NOT_FOUND') notFound();
    throw new Error(details.error);
  }
  const { state, mergedInto } = details.value;
  if (state === 'merged' && mergedInto !== undefined) permanentRedirect(`/anime/${mergedInto}`);
  return children;
}
