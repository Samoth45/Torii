'use client';
// Anime ranking (DISC-04): format and year filters, kept in the URL like the search, above the
// works. A change navigates and the server renders the new ranking.
import type { AnimeRankingResponse } from '@torii/shared';
import { Button, EmptyState, FilterSelect, FilterTextField, cn } from '@torii/ui';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { OfflineGate } from '../network/offline-gate';
import { animeRankingHref } from './ranking-params';
import type { AnimeRankingState } from './ranking-params';
import { AnimeRanking } from './ranking-section';

const FORMATS = ['tv', 'movie', 'ova', 'ona', 'special'] as const;
const NO_FILTER: AnimeRankingState = { format: undefined, year: undefined };

export function AnimeRankingView({
  state,
  ranking,
}: {
  readonly state: AnimeRankingState;
  readonly ranking: AnimeRankingResponse;
}) {
  const t = useTranslations('discover');
  const tAnime = useTranslations('anime');
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const go = (next: AnimeRankingState) => {
    // A navigation without network ends on the browser's error page: the page stays as it is.
    if (!navigator.onLine) return;
    startTransition(() => {
      router.push(animeRankingHref(next), { scroll: false });
    });
  };
  const active = (filter: string) => (value: string) => t('filters.active', { filter, value });
  const filtered = state.format !== undefined || state.year !== undefined;
  const reset = () => {
    go(NO_FILTER);
  };

  return (
    <div className="flex flex-col gap-6">
      <div role="group" aria-label={t('rankings.filters')} className="flex flex-wrap gap-2">
        <FilterSelect
          label={t('filters.format')}
          clearLabel={t('filters.formatAll')}
          options={FORMATS.map((format) => ({
            value: format,
            label: tAnime('format', { format }),
          }))}
          value={state.format}
          activeText={active(t('filters.format'))}
          onValueChange={(format) => {
            go({ ...state, format: FORMATS.find((value) => value === format) });
          }}
        />
        <FilterTextField
          label={t('filters.year')}
          inputMode="numeric"
          value={state.year === undefined ? undefined : String(state.year)}
          onValueChange={(value) => {
            const year = value === undefined ? undefined : Number(value);
            const valid =
              year !== undefined && Number.isInteger(year) && year >= 1900 && year <= 2100;
            go({ ...state, year: valid ? year : undefined });
          }}
          labels={{
            apply: t('filters.apply'),
            clear: t('filters.clear'),
            active: active(t('filters.year')),
          }}
        />
        {filtered ? (
          <Button variant="ghost" size="sm" onClick={reset} className="text-brand-text">
            {t('bar.reset')}
          </Button>
        ) : null}
      </div>
      <OfflineGate>
        {ranking.results.length === 0 ? (
          <EmptyState
            title={t('empty.title')}
            description={t('rankings.empty')}
            action={
              filtered ? (
                <Button variant="secondary" onClick={reset}>
                  {t('empty.reset')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div
            aria-busy={pending || undefined}
            className={cn('transition-opacity', pending && 'opacity-60')}
          >
            <AnimeRanking first={ranking} state={state} />
          </div>
        )}
      </OfflineGate>
    </div>
  );
}
