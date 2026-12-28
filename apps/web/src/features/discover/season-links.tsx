// Links to the previous and next seasons (DISC-03), and back to the current one from another.
import { isSameSeason, nextSeason, previousSeason, seasonAt } from '@torii/domain';
import type { AnimeSeason } from '@torii/domain';
import { Button } from '@torii/ui';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { seasonHref } from '../navigation/routes';
import { parseSeasonParams } from './season-params';

export async function SeasonLinks({ season }: { readonly season: AnimeSeason }) {
  const t = await getTranslations('discover.seasons');
  const tAnime = await getTranslations('anime');
  const current = seasonAt(Date.now());
  const name = ({ year, season: key }: AnimeSeason) =>
    tAnime('season', { season: key, year: String(year) });
  // No link past the years the API serves (4.3).
  const served = (target: AnimeSeason): boolean =>
    parseSeasonParams({ year: String(target.year), season: target.season }) !== null;
  const previous = previousSeason(season);
  const next = nextSeason(season);
  const links = [
    { key: 'previous', target: previous, label: t('previous', { season: name(previous) }) },
    ...(isSameSeason(season, current)
      ? []
      : [{ key: 'current', target: current, label: t('current') }]),
    { key: 'next', target: next, label: t('next', { season: name(next) }) },
  ].filter(({ target }) => served(target));
  return (
    <nav aria-label={t('navLabel')}>
      <ul role="list" className="flex flex-wrap gap-2">
        {links.map((link) => (
          <li key={link.key}>
            <Button asChild variant="secondary" size="sm">
              <Link href={seasonHref(link.target)}>{link.label}</Link>
            </Button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
