'use client';
// Anime page (CAT-01, specs 7.1): rendered on the server from the dataset answer, so the header and
// the facts paint at once (NFR-PERF-02), then enriched in the browser (titles, synopsis, banner,
// typed relations, people, « Où regarder »). Each enrichment block is left out when its source has
// nothing or fails (CAT-07 CA1, specs 7.3). Missing fields are omitted (CAT-01 CA1). Long lists
// show their first items and « Voir plus » (UI-12, limits in `list-limits.ts`).
import type { AnimeDetails, AnimeEnrichment, TagGroup, WatchProvider } from '@torii/shared';
import {
  AttributionNote,
  Badge,
  CharacterList,
  CountrySelect,
  RelationList,
  WhereToWatch,
  WorkHeader,
  resolveWorkTitle,
} from '@torii/ui';
import type { RelationItem, WatchPlatform, WorkTitles } from '@torii/ui';
import Link from 'next/link';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import type { ReactNode } from 'react';

import { legalRoutes, studioHref } from '../navigation/routes';
import { animeCredits } from './anime-credits';
import { animeFacts } from './anime-facts';
import type { AnimeFact } from './anime-facts';
import { animeRelations } from './anime-relations';
import { countryOptions, useCountry } from './country';
import { LIST_LIMITS } from './list-limits';
import { useAnimeEnrichment } from './use-anime-enrichment';
import { tagBadges } from './tag-links';
import { Names, Tags, useShowMoreLabels } from './work-sections';

const titlesOf = (details: AnimeDetails, enrichment: AnimeEnrichment | undefined): WorkTitles => ({
  defaultTitle: details.defaultTitle,
  englishTitle: enrichment?.titles?.en ?? details.titles?.en ?? null,
  frenchTitle: enrichment?.titles?.fr ?? details.titles?.fr ?? null,
});

function Facts({ facts }: { facts: readonly AnimeFact[] }) {
  const t = useTranslations('anime');
  const format = useFormatter();
  if (facts.length === 0) return null;
  const value = (fact: AnimeFact): ReactNode => {
    switch (fact.key) {
      case 'format':
        return t('format', { format: fact.format });
      case 'episodes':
        return format.number(fact.count, 'integer');
      case 'duration':
        return t('durationMinutes', { minutes: fact.minutes });
      case 'status':
        return t('status', { status: fact.status });
      case 'season':
        return t('season', { season: fact.season ?? 'none', year: String(fact.year) });
      case 'studios':
        return (
          <Names
            names={fact.studios.map(({ slug, name }) => ({
              key: slug,
              label: name,
              href: studioHref(slug),
            }))}
          />
        );
      case 'producers':
        return (
          <Names
            names={fact.names.map((name, index) => ({
              key: `${String(index)}:${name}`,
              label: name,
            }))}
          />
        );
      case 'score':
        return t('score', { score: format.number(fact.score, 'decimal') });
    }
  };
  return (
    <dl
      aria-label={t('factsLabel')}
      className="grid grid-cols-1 gap-x-6 gap-y-2 text-small sm:grid-cols-2"
    >
      {facts.map((fact) => (
        <div key={fact.key} data-fact={fact.key} className="flex min-w-0 gap-2">
          <dt className="shrink-0 text-text-muted">{t(`facts.${fact.key}`)}</dt>
          <dd className="min-w-0 text-text">{value(fact)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Availability({
  enrichment,
  loading,
  country,
  onCountryChange,
}: {
  enrichment: AnimeEnrichment | undefined;
  loading: boolean;
  country: string | null | undefined;
  onCountryChange: (country: string) => void;
}) {
  const t = useTranslations('availability');
  const locale = useLocale();
  const format = useFormatter();
  const countries = useMemo(() => countryOptions(locale), [locale]);
  // Source down, paused or the call failed: the block is left out (specs 7.3).
  if (
    !loading &&
    (enrichment === undefined || enrichment.availabilityStatus === 'source_unavailable')
  ) {
    return null;
  }
  const state = loading || enrichment === undefined ? 'loading' : enrichment.availabilityStatus;
  const availability = enrichment?.availability ?? null;
  const platforms = (availability?.providers ?? []).map(
    (provider: WatchProvider): WatchPlatform => ({
      id: provider.id,
      name: provider.name,
      logoUrl: provider.logoUrl,
      offers: format.list(provider.offers.map((offer) => t('offer', { offer }))),
    }),
  );
  return (
    <WhereToWatch
      state={state === 'source_unavailable' ? 'loading' : state}
      labels={{
        title: t('title'),
        loading: t('loading'),
        countryRequired: t('countryRequired'),
        unknown: t('unknown'),
        none: t('none'),
        seriesFallback: t('seriesFallback'),
        attribution: t('attribution'),
        viewOnTmdb: t('viewOnTmdb'),
      }}
      countrySelect={
        <CountrySelect
          countries={countries}
          value={country ?? null}
          onValueChange={onCountryChange}
          labels={{
            label: t('country.label'),
            placeholder: t('country.placeholder'),
            search: t('country.search'),
            empty: t('country.empty'),
          }}
        />
      }
      platforms={platforms}
      seriesFallback={availability?.seriesFallback ?? false}
      tmdbLink={availability?.link ?? null}
    />
  );
}

export function AnimeDetailsView({
  details,
  tagGroups,
}: {
  readonly details: AnimeDetails;
  /** Dataset tag groups (`GET /tags`), null when the list could not be read: raw tags then. */
  readonly tagGroups: readonly TagGroup[] | null;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const [country, setCountry] = useCountry();
  const query = useAnimeEnrichment(details.id, locale, country);
  const enrichment = query.data;
  const enrichmentLoading = query.isPending || (query.isPlaceholderData && query.isFetching);
  const showMoreLabels = useShowMoreLabels();

  const relations: RelationItem[] = animeRelations(
    details.relations,
    enrichment?.typedRelations ?? null,
  ).map((item) => ({
    key: item.key,
    title:
      item.work === undefined
        ? item.name
        : resolveWorkTitle(
            {
              defaultTitle: item.work.defaultTitle,
              englishTitle: item.work.titles?.en ?? null,
              frenchTitle: item.work.titles?.fr ?? null,
            },
            locale,
          ).main,
    description:
      item.type === null
        ? t('anime.relations.untyped', { media: item.mediaType })
        : t('anime.relations.typed', { type: item.type, media: item.mediaType }),
    href: item.href,
    coverUrl: item.work?.imageUrl,
  }));

  const synopsis = enrichment?.synopsis ?? null;

  return (
    <article className="flex flex-col gap-8 pb-8">
      <WorkHeader
        titles={titlesOf(details, enrichment)}
        locale={locale}
        coverUrl={details.imageUrl}
        bannerUrl={enrichment?.bannerUrl}
        notice={
          details.state === 'retired' ? (
            <Badge variant="outline" className="w-fit">
              {t('anime.retired')}
            </Badge>
          ) : undefined
        }
        meta={<Facts facts={animeFacts(details)} />}
      />
      <div className="grid gap-8 md:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-8 md:col-span-2">
          {synopsis === null ? null : (
            <section aria-labelledby="synopsis" className="flex flex-col gap-2">
              <h2 id="synopsis" className="text-h3 text-text">
                {t('anime.synopsis')}
              </h2>
              {synopsis.language === locale ? null : (
                <p className="text-small text-text-muted">
                  {t('anime.synopsisLanguage', { language: synopsis.language })}
                </p>
              )}
              <p
                lang={synopsis.language}
                className="max-w-(--measure-text) whitespace-pre-line text-body-lg text-text"
              >
                {synopsis.text}
              </p>
            </section>
          )}
          <Tags
            title={t('anime.tags')}
            tags={tagBadges(details.tags, tagGroups, 'anime', locale)}
          />
          <RelationList
            title={t('anime.relations.title')}
            items={relations}
            linkComponent={Link}
            limit={LIST_LIMITS.relations}
            showMoreLabels={showMoreLabels}
          />
          <CharacterList
            title={t('anime.people.title')}
            limit={LIST_LIMITS.people}
            showMoreLabels={showMoreLabels}
            groups={[
              {
                key: 'characters',
                title: t('anime.people.characters'),
                people: (enrichment?.characters ?? []).map((character, index) => ({
                  key: `${character.name}:${String(index)}`,
                  name: character.name,
                  detail: t('anime.people.role', { role: character.role }),
                })),
              },
              {
                key: 'staff',
                title: t('anime.people.staff'),
                people: (enrichment?.staff ?? []).map((member, index) => ({
                  key: `${member.name}:${String(index)}`,
                  name: member.name,
                  detail: format.list(member.positions, { type: 'unit' }),
                })),
              },
            ]}
          />
        </div>
        <Availability
          enrichment={enrichment}
          loading={enrichmentLoading || (query.isError && query.isFetching)}
          country={country}
          onCountryChange={setCountry}
        />
      </div>
      <AttributionNote
        label={t('credits.label')}
        credits={animeCredits(enrichment).map((credit) => t(`credits.${credit}`))}
        sources={{ href: legalRoutes.sources, label: t('credits.sources') }}
        linkComponent={Link}
      />
    </article>
  );
}
