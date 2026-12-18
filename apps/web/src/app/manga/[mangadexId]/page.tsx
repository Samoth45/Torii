// Manga page (specs 7.1, T-310): Server Component on the MangaDex answer of the API (T-306).
// Unknown works are settled by the layout (404).
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { getMangaDetails } from '../../../features/catalog/catalog-api';
import { MangaDetailsView } from '../../../features/catalog/manga-details-view';

type Props = { readonly params: Promise<{ mangadexId: string }> };

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const details = await getMangaDetails((await params).mangadexId);
  return details.ok ? { title: details.value.defaultTitle } : {};
};

export default async function MangaPage({ params }: Props) {
  const details = await getMangaDetails((await params).mangadexId);
  if (!details.ok) {
    if (details.error === 'WORK_NOT_FOUND') notFound();
    throw new Error(details.error);
  }
  return <MangaDetailsView details={details.value} />;
}
