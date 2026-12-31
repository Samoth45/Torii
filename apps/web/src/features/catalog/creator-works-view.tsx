'use client';
// Works of a studio or of a manga author (CAT-05, specs 7.1): name, order kept in the URL, first page
// rendered by the server, then « Voir plus ». No works: empty state. Offline: OfflineState.
import {
  SEARCH_MAX_PAGE,
  authorSortSchema,
  mangaAuthorResponseSchema,
  studioResponseSchema,
  studioSortSchema,
} from '@torii/shared';
import type {
  AuthorSort,
  MangaAuthorResponse,
  MangaAuthorWork,
  StudioResponse,
  StudioSort,
  WorkSummary,
} from '@torii/shared';
import { Button, EmptyState, FilterSelect, WorkGrid, cn } from '@torii/ui';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { useMorePages } from '../discover/use-more-pages';
import { OfflineGate } from '../network/offline-gate';
import { CatalogCard } from './catalog-card';
import { authorApiPath, authorPageHref, studioApiPath, studioPageHref } from './creator-params';

type Works = {
  readonly results: readonly (WorkSummary | MangaAuthorWork)[];
  readonly hasMore: boolean;
};

const readJson = async (url: string, signal: AbortSignal): Promise<unknown> => {
  const response = await fetch(url, { signal, headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`works ${String(response.status)}`);
  return response.json();
};

type CreatorWorksProps = {
  readonly kind: 'studio' | 'author';
  readonly name: string;
  readonly first: Works;
  readonly sort: string;
  readonly sorts: readonly string[];
  readonly hrefOf: (sort: string) => string;
  /** API path of a page in the current order. */
  readonly apiPath: (page: number) => string;
  readonly parse: (body: unknown) => Works;
};

function CreatorWorks(props: CreatorWorksProps) {
  const { kind, name, first, sort, sorts, hrefOf, apiPath, parse } = props;
  const t = useTranslations('creators');
  const tDiscover = useTranslations('discover');
  const tStates = useTranslations('states');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const more = useMorePages<Works>({
    key: ['creator', apiPath(1)],
    fetchPage: async (page, signal) => parse(await readJson(apiPath(page), signal)),
    maxPage: SEARCH_MAX_PAGE,
  });
  // A work may move between pages while the catalog changes: shown once.
  const works = [
    ...new Map(
      [first, ...more.pages].flatMap((page) => page.results).map((work) => [work.id, work]),
    ).values(),
  ];
  return (
    <div className="flex flex-col gap-6 py-6 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-small text-text-muted">{t('kind', { kind })}</p>
          <h1 className="text-h1 break-words text-text">{name}</h1>
        </div>
        {works.length === 0 ? null : (
          <FilterSelect
            label={tDiscover('sort.label')}
            options={sorts.map((value) => ({ value, label: t('sort', { sort: value }) }))}
            value={sort}
            triggerText={tDiscover('sort.trigger', { sort: t('sort', { sort }) })}
            onValueChange={(value) => {
              // Without network a navigation ends on the browser's error page.
              if (value === undefined || !navigator.onLine) return;
              startTransition(() => {
                router.push(hrefOf(value), { scroll: false });
              });
            }}
          />
        )}
      </div>
      <OfflineGate>
        {works.length === 0 ? (
          <EmptyState title={t('empty.title')} description={t('empty.description', { kind })} />
        ) : (
          <div
            aria-busy={pending || undefined}
            className={cn('flex flex-col gap-4 transition-opacity', pending && 'opacity-60')}
          >
            <WorkGrid aria-label={t('works', { name })} aria-busy={more.loading || undefined}>
              {works.map((work) => (
                <CatalogCard
                  key={work.id}
                  work={work}
                  {...('roles' in work ? { roles: work.roles } : {})}
                />
              ))}
            </WorkGrid>
            {more.failed ? (
              <p role="alert" className="text-center text-body text-text-muted">
                {tDiscover('results.moreError')}
              </p>
            ) : null}
            {more.hasMore(first.hasMore) ? (
              <Button
                variant="secondary"
                className="mx-auto"
                loading={more.loading}
                onClick={more.more}
              >
                {more.failed
                  ? tStates('retry')
                  : tDiscover(kind === 'author' ? 'results.moreManga' : 'results.moreAnime')}
              </Button>
            ) : null}
          </div>
        )}
        {kind === 'author' ? (
          <p className="text-caption text-text-subtle">{tDiscover('results.mangaCredit')}</p>
        ) : null}
      </OfflineGate>
    </div>
  );
}

export function StudioView({
  first,
  sort,
}: {
  readonly first: StudioResponse;
  readonly sort: StudioSort;
}) {
  const { slug, name } = first.studio;
  return (
    <CreatorWorks
      kind="studio"
      name={name}
      first={first}
      sort={sort}
      sorts={studioSortSchema.options}
      hrefOf={(value) => studioPageHref(slug, studioSortSchema.parse(value))}
      apiPath={(page) => studioApiPath(slug, sort, page)}
      parse={(body) => studioResponseSchema.parse(body)}
    />
  );
}

export function AuthorView({
  first,
  sort,
}: {
  readonly first: MangaAuthorResponse;
  readonly sort: AuthorSort;
}) {
  const { id, name } = first.author;
  return (
    <CreatorWorks
      kind="author"
      name={name}
      first={first}
      sort={sort}
      sorts={authorSortSchema.options}
      hrefOf={(value) => authorPageHref(id, authorSortSchema.parse(value))}
      apiPath={(page) => authorApiPath(id, sort, page)}
      parse={(body) => mangaAuthorResponseSchema.parse(body)}
    />
  );
}
