// Manga page (CAT-02, specs 7.1): rendered on the server from the MangaDex answer of the API (T-306),
// no enrichment island. Missing fields are omitted (CAT-03). Authors and artists lead to their works
// (CAT-05). The rating is the MangaDex Bayesian one, named as such (DISC-05). « Où lire » lists
// the official links with their domain (DISPO-03). The MangaDex credit is always shown (CAT-08).
// No chapter list, no scanlation group, no unofficial reading link (CAT-02 CA2): the API sends none.
// Related works come with T-317.
import type { MangaDetails, TagGroup } from '@torii/shared';
import { AttributionNote, OfficialLinks, WorkHeader } from '@torii/ui';
import type { OfficialLinkItem, WorkTitles } from '@torii/ui';
import Link from 'next/link';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { authorHref, legalRoutes } from '../navigation/routes';
import { mangaDescription, mangaFacts } from './manga-facts';
import type { MangaFact } from './manga-facts';
import { tagBadges } from './tag-links';
import { Names, Tags } from './work-sections';

const titlesOf = (details: MangaDetails): WorkTitles => ({
  defaultTitle: details.defaultTitle,
  englishTitle: details.titles?.en ?? null,
  frenchTitle: details.titles?.fr ?? null,
});

function Facts({ facts }: { readonly facts: readonly MangaFact[] }) {
  const t = useTranslations('manga');
  const format = useFormatter();
  if (facts.length === 0) return null;
  const value = (fact: MangaFact): ReactNode => {
    switch (fact.key) {
      case 'status':
        return t('status', { status: fact.status });
      case 'demographic':
        return t('demographic', { demographic: fact.demographic });
      case 'year':
        return String(fact.year);
      case 'chapters':
        return format.number(fact.count, 'integer');
      case 'authors':
      case 'artists':
        return (
          <Names
            names={fact.people.map((person) => ({
              key: person.id,
              label: person.name,
              href: authorHref(person.id),
            }))}
          />
        );
      case 'rating':
        return t('rating', { rating: format.number(fact.rating, 'decimal') });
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

export function MangaDetailsView({
  details,
  tagGroups,
}: {
  readonly details: MangaDetails;
  /** MangaDex tag groups (`GET /tags`), null when the list could not be read: raw tags then. */
  readonly tagGroups: readonly TagGroup[] | null;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const description = mangaDescription(details.descriptions, locale);
  const links: OfficialLinkItem[] = details.officialLinks.map((link) => ({
    key: `${link.key}:${link.url}`,
    label: t('manga.links.site', { key: link.key }),
    url: link.url,
    domain: link.domain,
  }));

  return (
    <article className="flex flex-col gap-8 pb-8">
      <WorkHeader
        titles={titlesOf(details)}
        locale={locale}
        coverUrl={details.largeImageUrl ?? details.imageUrl}
        meta={<Facts facts={mangaFacts(details)} />}
      />
      <div className="grid gap-8 md:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-8 md:col-span-2">
          {description === null ? null : (
            <section aria-labelledby="description" className="flex flex-col gap-2">
              <h2 id="description" className="text-h3 text-text">
                {t('manga.description')}
              </h2>
              {description.language === locale ? null : (
                <p className="text-small text-text-muted">
                  {t('manga.descriptionLanguage', { language: description.language })}
                </p>
              )}
              <p
                lang={description.language}
                className="max-w-(--measure-text) whitespace-pre-line text-body-lg text-text"
              >
                {description.text}
              </p>
            </section>
          )}
          <Tags
            title={t('manga.tags')}
            tags={tagBadges(details.tags, tagGroups, 'manga', locale)}
          />
        </div>
        <OfficialLinks
          links={links}
          labels={{
            title: t('manga.links.title'),
            loading: t('manga.links.loading'),
            empty: t('manga.links.empty'),
            notice: t('manga.links.notice'),
          }}
        />
      </div>
      <AttributionNote
        label={t('credits.label')}
        credits={[t('credits.mangadex')]}
        sources={{ href: legalRoutes.sources, label: t('credits.sources') }}
        linkComponent={Link}
      />
    </article>
  );
}
