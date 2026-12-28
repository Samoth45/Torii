'use client';
// A ranking (DISC-04, DISC-05): the first page rendered by the server, then « Voir plus » for the
// next ones. The place of each work is on its cover, its score in the facts. The source of the
// order is always written above the works (DISC-05 CA1).
import {
  MANGA_RANKING_MAX_PAGE,
  SEARCH_MAX_PAGE,
  animeRankingResponseSchema,
  mangaRankingResponseSchema,
} from '@torii/shared';
import type {
  AnimeRankingResponse,
  MangaRankingResponse,
  RankedAnime,
  RankedManga,
} from '@torii/shared';
import { Button, WorkGrid } from '@torii/ui';
import { useTranslations } from 'next-intl';

import { CatalogCard } from '../catalog/catalog-card';
import { animeRankingApiPath, mangaRankingApiPath } from './ranking-params';
import type { AnimeRankingState } from './ranking-params';
import { useMorePages } from './use-more-pages';

type Ranking = AnimeRankingResponse | MangaRankingResponse;

const worksOf = (page: Ranking): readonly (RankedAnime | RankedManga)[] => page.results;

const readJson = async (url: string, signal: AbortSignal): Promise<unknown> => {
  const response = await fetch(url, { signal, headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`ranking ${String(response.status)}`);
  return response.json();
};

type RankingListProps = {
  readonly first: Ranking;
  readonly more: ReturnType<typeof useMorePages<Ranking>>;
};

function RankingList({ first, more }: RankingListProps) {
  const t = useTranslations('discover');
  const tStates = useTranslations('states');
  // A work may move between pages while the ranking changes: shown once.
  const works = [
    ...new Map([first, ...more.pages].flatMap(worksOf).map((work) => [work.id, work])).values(),
  ];
  return (
    <div className="flex flex-col gap-4">
      <p className="text-small text-text-muted">{t('rankings.source', { source: first.source })}</p>
      <WorkGrid
        aria-label={t('rankings.list', { source: first.source })}
        aria-busy={more.loading || undefined}
      >
        {works.map((work) => (
          <CatalogCard
            key={work.id}
            work={work}
            rank={work.rank}
            score={'score' in work ? work.score : work.rating}
          />
        ))}
      </WorkGrid>
      {more.failed ? (
        <p role="alert" className="text-center text-body text-text-muted">
          {t('results.moreError')}
        </p>
      ) : null}
      {more.hasMore(first.hasMore) ? (
        <Button variant="secondary" className="mx-auto" loading={more.loading} onClick={more.more}>
          {more.failed
            ? tStates('retry')
            : t(first.source === 'mangadex' ? 'results.moreManga' : 'results.moreAnime')}
        </Button>
      ) : null}
    </div>
  );
}

export function AnimeRanking({
  first,
  state,
}: {
  readonly first: AnimeRankingResponse;
  readonly state: AnimeRankingState;
}) {
  const more = useMorePages<Ranking>({
    key: ['ranking', animeRankingApiPath(state)],
    fetchPage: async (page, signal) =>
      animeRankingResponseSchema.parse(await readJson(animeRankingApiPath(state, page), signal)),
    maxPage: SEARCH_MAX_PAGE,
  });
  return <RankingList first={first} more={more} />;
}

export function MangaRanking({ first }: { readonly first: MangaRankingResponse }) {
  const more = useMorePages<Ranking>({
    key: ['ranking', mangaRankingApiPath()],
    fetchPage: async (page, signal) =>
      mangaRankingResponseSchema.parse(await readJson(mangaRankingApiPath(page), signal)),
    maxPage: MANGA_RANKING_MAX_PAGE,
  });
  return <RankingList first={first} more={more} />;
}
