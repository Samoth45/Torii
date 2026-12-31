'use client';
// Card of a work read from the catalog API (search, seasons, rankings, popular): title of LANG-02,
// known facts, link to its page. In a ranking: its place on the cover and its score first.
import type { MangaRole, WorkSummary } from '@torii/shared';
import { WorkCard } from '@torii/ui';
import type { WorkTitles } from '@torii/ui';
import Link from 'next/link';
import { useFormatter, useLocale, useTranslations } from 'next-intl';

const titlesOf = (work: WorkSummary): WorkTitles => ({
  defaultTitle: work.defaultTitle,
  englishTitle: work.titles?.en ?? null,
  frenchTitle: work.titles?.fr ?? null,
});

const hrefOf = (work: WorkSummary): string =>
  work.mediaType === 'manga' && work.mangadexId !== undefined
    ? `/manga/${work.mangadexId}`
    : `/anime/${work.id}`;

export type CatalogCardProps = {
  readonly work: WorkSummary;
  readonly rank?: number;
  /** Dataset score or MangaDex rating, out of 10. The page names its source. */
  readonly score?: number | undefined;
  /** Author page: what the person did in this manga. */
  readonly roles?: readonly MangaRole[];
};

export function CatalogCard({ work, rank, score, roles }: CatalogCardProps) {
  const t = useTranslations('discover.results');
  const tAnime = useTranslations('anime');
  const tCreators = useTranslations('creators');
  const locale = useLocale();
  const format = useFormatter();
  const manga = work.mediaType === 'manga';
  // « 9,10 / 10, Série TV, 28 ép., 2023 » or « 214 ch., 2014 »: the known facts, each translated.
  const facts: string[] = [];
  if (roles !== undefined) {
    facts.push(tCreators('role', { role: roles.length > 1 ? 'both' : (roles[0] ?? 'author') }));
  }
  if (score !== undefined) {
    facts.push(tAnime('score', { score: format.number(score, 'score') }));
  }
  if (work.format !== undefined && work.format !== 'unknown') {
    facts.push(tAnime('format', { format: work.format }));
  }
  if (work.total !== undefined && work.format !== 'movie') {
    facts.push(t(manga ? 'chapters' : 'episodes', { count: work.total }));
  }
  if (work.year !== undefined) facts.push(String(work.year));
  return (
    <WorkCard
      titles={titlesOf(work)}
      locale={locale}
      mediaType={manga ? 'manga' : 'anime'}
      coverUrl={work.imageUrl}
      meta={facts.join(t('separator'))}
      {...(rank === undefined ? {} : { rank: format.number(rank, 'integer') })}
      open={{ href: hrefOf(work), linkComponent: Link }}
    />
  );
}
