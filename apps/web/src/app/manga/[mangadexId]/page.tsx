// Manga page (specs 7.1, T-310): Server Component on the MangaDex answer of the API (T-306).
// Unknown works are settled by the layout (404).
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { getMangaDetails, getTagGroups } from '../../../features/catalog/catalog-api';
import { MangaDetailsView } from '../../../features/catalog/manga-details-view';

type Props = { readonly params: Promise<{ mangadexId: string }> };

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const details = await getMangaDetails((await params).mangadexId);
  return details.ok ? { title: details.value.defaultTitle } : {};
};

export default async function MangaPage({ params }: Props) {
  const [details, tagGroups] = await Promise.all([
    getMangaDetails((await params).mangadexId),
    getTagGroups('mangadex'),
  ]);
  if (!details.ok) {
    if (details.error === 'WORK_NOT_FOUND') notFound();
    throw new Error(details.error);
  }
  // Tag labels (CAT-06): without the list (MangaDex down), the raw tags are shown and linked.
  return (
    <MangaDetailsView details={details.value} tagGroups={tagGroups.ok ? tagGroups.value : null} />
  );
}
