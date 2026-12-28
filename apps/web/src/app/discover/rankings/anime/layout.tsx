// Title of the rankings and the Anime / Manga choice, kept while the page loads.
import type { ReactNode } from 'react';

import { RankingSection } from '../../../../features/discover/ranking-layout';

export default function AnimeRankingLayout({ children }: { readonly children: ReactNode }) {
  return <RankingSection type="anime">{children}</RankingSection>;
}
