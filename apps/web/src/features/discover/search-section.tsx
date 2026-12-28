'use client';
// One block of the Discover results (T-306, specs 4.3): Anime or Manga, its first page rendered by
// the server, then « Voir plus » for the next ones (`useSearchMore`). MangaDex down: a message in
// the Manga section only, the Anime section stays as it is (NFR-RES-01).
import type { SearchBlock, SearchSort } from '@torii/shared';
import { Button, WorkGrid } from '@torii/ui';
import { useTranslations } from 'next-intl';

import { CatalogCard } from '../catalog/catalog-card';
import type { DiscoverState } from './discover-params';
import { useSearchMore } from './use-search-more';

type MangaBlock = SearchBlock & { readonly error?: string | undefined };

export type SearchSectionProps = {
  readonly type: 'anime' | 'manga';
  readonly block: MangaBlock;
  readonly state: DiscoverState;
  readonly sort: SearchSort;
};

export function SearchSection({ type, block, state, sort }: SearchSectionProps) {
  const t = useTranslations('discover.results');
  const tStates = useTranslations('states');
  const more = useSearchMore(state, type);
  const headingId = `results-${type}`;
  const unavailable = block.error !== undefined;
  // A work may move between pages while the catalog changes: shown once.
  const works = [
    ...new Map(
      [block, ...more.pages].flatMap((page) => page.results).map((work) => [work.id, work]),
    ).values(),
  ];

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 id={headingId} className="text-h2 text-text">
          {t(type)}
        </h2>
        {works.length > 0 ? (
          <span className="text-small text-text-subtle">
            {t(type === 'anime' ? 'animeSorted' : 'mangaSorted', { sort })}
          </span>
        ) : null}
      </div>
      {unavailable ? (
        <p role="status" className="text-body text-text-muted">
          {t('mangaUnavailable')}
        </p>
      ) : works.length === 0 ? (
        <p className="text-body text-text-muted">
          {t(type === 'anime' ? 'animeEmpty' : 'mangaEmpty')}
        </p>
      ) : (
        <WorkGrid aria-label={t(type)} aria-busy={more.loading || undefined}>
          {works.map((work) => (
            <CatalogCard key={work.id} work={work} />
          ))}
        </WorkGrid>
      )}
      {more.failed ? (
        <p role="alert" className="text-center text-body text-text-muted">
          {t('moreError')}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        {type === 'manga' ? (
          <span className="text-caption text-text-subtle">{t('mangaCredit')}</span>
        ) : null}
        {!unavailable && more.hasMore(block.hasMore) ? (
          <Button
            variant="secondary"
            className="mx-auto"
            loading={more.loading}
            onClick={more.more}
          >
            {more.failed ? tStates('retry') : t(type === 'anime' ? 'moreAnime' : 'moreManga')}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
