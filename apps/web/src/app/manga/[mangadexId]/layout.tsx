// State of the manga before anything is streamed (specs 4.3): the layout runs above the loading
// boundary of the page, so an unknown, excluded or erotic work answers a real 404 (behind
// `loading.tsx` it would be a 200). MangaDex down shows the error state. The page reads the same
// answer: the fetch is memoized for the request.
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { getMangaDetails } from '../../../features/catalog/catalog-api';

export default async function MangaLayout({
  params,
  children,
}: {
  readonly params: Promise<{ mangadexId: string }>;
  readonly children: ReactNode;
}) {
  const details = await getMangaDetails((await params).mangadexId);
  if (!details.ok) {
    if (details.error === 'WORK_NOT_FOUND') notFound();
    throw new Error(details.error);
  }
  return children;
}
