'use client';
// Discover page (DISC-01, DISC-02, specs 7.1, design/screens/Decouvrir*.dc.html): title search,
// filters and two result blocks. The state lives in the URL (`discover-params.ts`): every change
// navigates to the new URL and the server renders the results. Tag menus read `GET /tags` (T-313):
// genres first, labels of the interface language, exclude-only groups in « Exclure » only.
// Offline (UI-11): the results give way to OfflineState, and a change waits for the network rather
// than failing on a browser error page.
import type { CatalogSearchResponse, SearchSort, TagGroup } from '@torii/shared';
import {
  Button,
  EmptyState,
  FilterBar,
  FilterGroupLabel,
  FilterSelect,
  FilterTagPicker,
  FilterTextField,
  Input,
  OfflineState,
  SegmentedControl,
  cn,
} from '@torii/ui';
import type { FilterChip, TagPickerGroup } from '@torii/ui';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import type { FormEvent } from 'react';

import { tagLabel } from '../catalog/tag-links';
import { useOnline } from '../network/use-online';
import {
  chipsOf,
  discoverHref,
  discoverTypes,
  resetFilters,
  withType,
  withoutChip,
} from './discover-params';
import type { DiscoverChip, DiscoverState } from './discover-params';
import { SearchSection } from './search-section';

const STATUSES = ['finished', 'ongoing', 'upcoming'] as const;
const FORMATS = ['tv', 'movie', 'ova', 'ona', 'special'] as const;
const SEASONS = ['winter', 'spring', 'summer', 'fall'] as const;
const DEMOGRAPHICS = ['shounen', 'shoujo', 'seinen', 'josei'] as const;
const SEARCH_MAX_TAGS = 10;

export type DiscoverViewProps = {
  readonly state: DiscoverState;
  readonly results: CatalogSearchResponse;
  /** Tag groups of the source of the menus; null when `GET /tags` failed. */
  readonly tagGroups: readonly TagGroup[] | null;
};

export function DiscoverView({ state, results, tagGroups }: DiscoverViewProps) {
  const t = useTranslations('discover');
  const tAnime = useTranslations('anime');
  const tManga = useTranslations('manga');
  const tStates = useTranslations('states');
  const locale = useLocale();
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [copied, setCopied] = useState(false);

  const go = (next: DiscoverState) => {
    // A navigation without network ends on the browser's error page: the page stays as it is.
    if (!navigator.onLine) return;
    startTransition(() => {
      router.push(discoverHref(next), { scroll: false });
    });
  };

  const sort: SearchSort = state.sort ?? (state.q === undefined ? 'score' : 'relevance');

  // --- Tags ---
  const labelOfKey = (key: string): string => {
    const group = tagGroups?.find((candidate) => candidate.key === key);
    return group === undefined ? key : tagLabel(group, locale);
  };
  const pickerGroups = (includeExcludeOnly: boolean): TagPickerGroup[] => {
    const groups = (tagGroups ?? []).filter((group) => includeExcludeOnly || !group.excludeOnly);
    const option = (group: TagGroup) => ({ value: group.key, label: tagLabel(group, locale) });
    return [
      {
        heading: t('filters.genresHeading'),
        options: groups.filter((group) => group.category === 'genre').map(option),
      },
      {
        heading: t('filters.otherTagsHeading'),
        options: groups.filter((group) => group.category !== 'genre').map(option),
      },
    ];
  };
  const tagLabels = (count: (n: number) => string) => ({
    search: t('filters.tagSearch'),
    empty: tagGroups === null ? t('filters.tagsUnavailable') : t('filters.tagEmpty'),
    selected: t('filters.tagSelected'),
    count,
  });

  // --- Chips ---
  const chipLabel = (chip: DiscoverChip): string => {
    switch (chip.kind) {
      case 'genres':
        return labelOfKey(chip.value);
      case 'exclude':
        return t('bar.excludeChip', { label: labelOfKey(chip.value) });
      case 'status':
        return t('filters.statusValue', { status: chip.value });
      case 'format':
        return tAnime('format', { format: chip.value });
      case 'season':
        return t('filters.seasonValue', { season: chip.value });
      case 'demographic':
        return tManga('demographic', { demographic: chip.value });
      case 'year':
        return chip.value;
      case 'studio':
        return t('filters.active', { filter: t('filters.studio'), value: chip.value });
    }
  };
  const chips: FilterChip[] = chipsOf(state).map((chip) => ({
    id: chip.id,
    label: chipLabel(chip),
  }));

  const options = <T extends string>(values: readonly T[], label: (value: T) => string) =>
    values.map((value) => ({ value, label: label(value) }));
  const active = (filter: string) => (value: string) => t('filters.active', { filter, value });

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = new FormData(event.currentTarget).get('q');
    const q = typeof typed === 'string' && typed.trim() !== '' ? typed.trim() : undefined;
    // `relevance` needs a query (4.3): without one, back to the default sort.
    go({
      ...state,
      q,
      sort: q === undefined && state.sort === 'relevance' ? undefined : state.sort,
    });
  };

  const copyLink = () => {
    void navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      window.setTimeout(() => {
        setCopied(false);
      }, 2000);
    });
  };

  const showAnimeFilters = state.type !== 'manga';
  const showMangaFilters = state.type !== 'anime';
  const filters = (
    <>
      <FilterTagPicker
        label={t('filters.genres')}
        groups={pickerGroups(false)}
        values={state.genres}
        max={SEARCH_MAX_TAGS}
        onValuesChange={(genres) => {
          go({ ...state, genres });
        }}
        labels={tagLabels((count) => t('filters.genresCount', { count }))}
      />
      <FilterTagPicker
        label={t('filters.exclude')}
        groups={pickerGroups(true)}
        values={state.exclude}
        max={SEARCH_MAX_TAGS}
        onValuesChange={(exclude) => {
          go({ ...state, exclude });
        }}
        labels={tagLabels((count) => t('filters.excludeCount', { count }))}
      />
      <FilterSelect
        label={t('filters.status')}
        clearLabel={t('filters.statusAll')}
        options={options(STATUSES, (status) => t('filters.statusValue', { status }))}
        value={state.status}
        activeText={active(t('filters.status'))}
        onValueChange={(status) => {
          go({ ...state, status: STATUSES.find((value) => value === status) });
        }}
      />
      <FilterTextField
        label={t('filters.year')}
        inputMode="numeric"
        value={state.year === undefined ? undefined : String(state.year)}
        onValueChange={(year) => {
          const parsed = year === undefined ? undefined : Number(year);
          go({
            ...state,
            year:
              parsed !== undefined && Number.isInteger(parsed) && parsed >= 1900 && parsed <= 2100
                ? parsed
                : undefined,
          });
        }}
        labels={{
          apply: t('filters.apply'),
          clear: t('filters.clear'),
          active: active(t('filters.year')),
        }}
      />
      {showAnimeFilters ? (
        <>
          {state.type === 'all' ? (
            <FilterGroupLabel>{t('filters.animeOnly')}</FilterGroupLabel>
          ) : null}
          <FilterSelect
            label={t('filters.format')}
            clearLabel={t('filters.formatAll')}
            options={options(FORMATS, (format) => tAnime('format', { format }))}
            value={state.format}
            activeText={active(t('filters.format'))}
            onValueChange={(format) => {
              go({ ...state, format: FORMATS.find((value) => value === format) });
            }}
          />
          <FilterSelect
            label={t('filters.season')}
            clearLabel={t('filters.seasonAll')}
            options={options(SEASONS, (season) => t('filters.seasonValue', { season }))}
            value={state.season}
            activeText={active(t('filters.season'))}
            onValueChange={(season) => {
              go({ ...state, season: SEASONS.find((value) => value === season) });
            }}
          />
          <FilterTextField
            label={t('filters.studio')}
            value={state.studio}
            onValueChange={(studio) => {
              go({ ...state, studio });
            }}
            labels={{
              apply: t('filters.apply'),
              clear: t('filters.clear'),
              active: active(t('filters.studio')),
            }}
          />
        </>
      ) : null}
      {showMangaFilters ? (
        <>
          {state.type === 'all' ? (
            <FilterGroupLabel>{t('filters.mangaOnly')}</FilterGroupLabel>
          ) : null}
          <FilterSelect
            label={t('filters.demographic')}
            clearLabel={t('filters.demographicAll')}
            options={options(DEMOGRAPHICS, (demographic) => tManga('demographic', { demographic }))}
            value={state.demographic}
            activeText={active(t('filters.demographic'))}
            onValueChange={(demographic) => {
              go({ ...state, demographic: DEMOGRAPHICS.find((value) => value === demographic) });
            }}
          />
        </>
      ) : null}
    </>
  );

  const sorts: readonly SearchSort[] =
    state.q === undefined ? ['score', 'year', 'title'] : ['relevance', 'score', 'year', 'title'];

  const blocks = [results.anime, results.manga];
  const noResult = blocks.every(
    (block) =>
      block === null ||
      (block.results.length === 0 && !('error' in block && block.error !== undefined)),
  );

  return (
    <div className="flex flex-col gap-8 py-6 md:gap-10 md:py-8">
      <section className="flex flex-col gap-4">
        <h1 className="text-h1 text-text">{t('title')}</h1>
        <FilterBar
          search={
            <form role="search" aria-label={t('search.label')} onSubmit={submitSearch}>
              <label className="relative block">
                <span className="sr-only">{t('search.label')}</span>
                <Input
                  key={state.q ?? ''}
                  type="search"
                  name="q"
                  defaultValue={state.q ?? ''}
                  placeholder={t('search.placeholder')}
                  enterKeyHint="search"
                  className="h-11 text-body-lg md:h-11"
                />
              </label>
            </form>
          }
          mediaType={
            <SegmentedControl
              label={t('type.label')}
              value={state.type}
              options={discoverTypes.map((type) => ({
                value: type,
                label: t('type.value', { type }),
              }))}
              onValueChange={(type) => {
                const next = discoverTypes.find((value) => value === type);
                if (next !== undefined) go(withType(state, next));
              }}
            />
          }
          filters={filters}
          sort={
            <FilterSelect
              label={t('sort.label')}
              options={sorts.map((value) => ({ value, label: t('sort.value', { sort: value }) }))}
              value={sort}
              triggerText={t('sort.trigger', { sort: t('sort.value', { sort }) })}
              onValueChange={(value) => {
                const next = sorts.find((candidate) => candidate === value);
                go({ ...state, sort: next });
              }}
            />
          }
          chips={chips}
          onRemoveChip={(id) => {
            go(withoutChip(state, id));
          }}
          onReset={() => {
            go(resetFilters(state));
          }}
          actions={
            <Button variant="secondary" size="sm" onClick={copyLink} aria-live="polite">
              {copied ? t('bar.linkCopied') : t('bar.copyLink')}
            </Button>
          }
          labels={{
            filters: (count) => t('bar.filters', { count }),
            sheetTitle: t('bar.sheetTitle'),
            close: t('bar.close'),
            activeFilters: t('bar.activeFilters'),
            remove: (label) => t('bar.remove', { label }),
            reset: t('bar.reset'),
          }}
        />
      </section>

      {!online ? (
        <OfflineState
          title={tStates('offline.title')}
          description={tStates('offline.description')}
          action={
            <Button
              onClick={() => {
                router.refresh();
              }}
            >
              {tStates('retry')}
            </Button>
          }
        />
      ) : noResult ? (
        <EmptyState
          title={t('empty.title')}
          description={t('empty.description')}
          action={
            chips.length > 0 ? (
              <Button
                variant="secondary"
                onClick={() => {
                  go(resetFilters(state));
                }}
              >
                {t('empty.reset')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div
          aria-busy={pending || undefined}
          className={cn('flex flex-col gap-10 transition-opacity', pending && 'opacity-60')}
        >
          {results.anime === null ? null : (
            <SearchSection type="anime" block={results.anime} state={state} sort={sort} />
          )}
          {results.manga === null ? null : (
            <SearchSection type="manga" block={results.manga} state={state} sort={sort} />
          )}
        </div>
      )}
    </div>
  );
}
