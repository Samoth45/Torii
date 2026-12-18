// « Où regarder » of an anime page (DISPO-01, DISPO-02, V-09 § 5.2). The country in use stays visible
// above the platforms, with the selector to change it (the caller's `countrySelect`). States:
// - `loading`: placeholders;
// - `country_required`: no country yet, only the selector and a hint (DISPO-02);
// - `listed`: the platforms, each with its offers, or a message when there is none in that country.
//   « Disponibilités de la série » when they are the series' (CA4). The JustWatch credit, in text
//   and without a logo (CA2), and the optional « Voir sur TMDB » link;
// - `unknown`: no match with the source, « disponibilité inconnue », without error (CA3).
// A source down is not a state: the page leaves the block out (specs 7.3).
// Platform logos come from image.tmdb.org, unmodified and decorative: the name is the text.
import { ExternalLink } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { useId } from 'react';

import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';
import { Skeleton } from '../../primitives/Skeleton/Skeleton.js';

export type WhereToWatchState = 'loading' | 'country_required' | 'listed' | 'unknown';

export type WatchPlatform = {
  readonly id: number;
  readonly name: string;
  readonly logoUrl: string | null;
  /** Translated offers (« Abonnement, Location »). */
  readonly offers: string;
};

export type WhereToWatchLabels = {
  /** Heading (« Où regarder »). */
  readonly title: string;
  readonly loading: string;
  /** No country yet (« Choisir un pays pour voir les plateformes »). */
  readonly countryRequired: string;
  /** « Disponibilité inconnue ». */
  readonly unknown: string;
  /** No platform in the chosen country. */
  readonly none: string;
  /** « Disponibilités de la série ». */
  readonly seriesFallback: string;
  /** « Données de disponibilité : JustWatch ». */
  readonly attribution: string;
  /** « Voir sur TMDB ». */
  readonly viewOnTmdb: string;
};

export type WhereToWatchProps = Omit<ComponentProps<'section'>, 'children'> & {
  readonly state: WhereToWatchState;
  readonly labels: WhereToWatchLabels;
  /** The country selector (CountrySelect), shown above the platforms. */
  readonly countrySelect?: ReactNode;
  readonly platforms?: readonly WatchPlatform[];
  readonly seriesFallback?: boolean;
  /** TMDB page of the offers, for « Voir sur TMDB ». */
  readonly tmdbLink?: string | null;
};

function Platforms({ platforms }: { platforms: readonly WatchPlatform[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {platforms.map((platform) => (
        <li key={platform.id} className="flex items-center gap-3">
          {platform.logoUrl === null ? (
            <span aria-hidden className="size-10 shrink-0 rounded-md bg-surface-2" />
          ) : (
            <img
              src={platform.logoUrl}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="size-10 shrink-0 rounded-md border border-border"
            />
          )}
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-body-strong text-text">{platform.name}</span>
            <span className="truncate text-small text-text-muted">{platform.offers}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function WhereToWatch({
  state,
  labels,
  countrySelect,
  platforms = [],
  seriesFallback = false,
  tmdbLink = null,
  className,
  ...props
}: WhereToWatchProps) {
  const titleId = useId();
  return (
    <section
      data-slot="where-to-watch"
      data-state={state}
      aria-labelledby={titleId}
      aria-busy={state === 'loading' ? true : undefined}
      className={cn('flex flex-col gap-3', className)}
      {...props}
    >
      <h2 id={titleId} className="text-h3 text-text">
        {labels.title}
      </h2>
      {state === 'loading' ? (
        <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">{labels.loading}</span>
          {[0, 1].map((index) => (
            <div key={index} aria-hidden className="flex items-center gap-3">
              <Skeleton className="size-10" />
              <Skeleton className="h-4 w-40 rounded-sm" />
            </div>
          ))}
        </div>
      ) : (
        <>
          {countrySelect}
          {state === 'country_required' ? (
            <p className="text-body text-text-muted">{labels.countryRequired}</p>
          ) : null}
          {state === 'unknown' ? (
            <p className="text-body text-text-muted">{labels.unknown}</p>
          ) : null}
          {state === 'listed' ? (
            <>
              {seriesFallback ? (
                <p className="text-small text-text-muted">{labels.seriesFallback}</p>
              ) : null}
              {platforms.length === 0 ? (
                <p className="text-body text-text-muted">{labels.none}</p>
              ) : (
                <Platforms platforms={platforms} />
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-text-muted">
                <p>{labels.attribution}</p>
                {tmdbLink === null ? null : (
                  <a
                    href={tmdbLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      'inline-flex items-center gap-1 rounded-sm text-text underline underline-offset-2',
                      focusRing,
                    )}
                  >
                    {labels.viewOnTmdb}
                    <ExternalLink aria-hidden className="size-3" />
                  </a>
                )}
              </div>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
