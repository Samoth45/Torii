// Anime page (specs 7.1, T-309): Server Component on the dataset answer, enrichment island in the
// browser. Unknown and merged works are settled by the layout (404, 308).
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { AnimeDetailsView } from '../../../features/catalog/anime-details-view';
import { getAnimeDetails, getTagGroups } from '../../../features/catalog/catalog-api';

type Props = { readonly params: Promise<{ id: string }> };

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const details = await getAnimeDetails((await params).id);
  return details.ok ? { title: details.value.defaultTitle } : {};
};

export default async function AnimePage({ params }: Props) {
  const [details, tagGroups] = await Promise.all([
    getAnimeDetails((await params).id),
    getTagGroups('anime_dataset'),
  ]);
  if (!details.ok) {
    if (details.error === 'WORK_NOT_FOUND') notFound();
    throw new Error(details.error);
  }
  // Tag labels and group keys (CAT-06): without the list, the raw tags are shown and linked.
  return (
    <AnimeDetailsView details={details.value} tagGroups={tagGroups.ok ? tagGroups.value : null} />
  );
}
