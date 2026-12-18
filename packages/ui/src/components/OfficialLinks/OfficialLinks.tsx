// « Où lire » of a manga page (DISPO-03, V-07 § 5): the official links MangaDex lists. They are entered
// by the MangaDex community and cannot be checked against a list of known sites (CA1): each link
// shows its domain next to its name, so the reader sees where it leads before following it. The
// caller passes https links only, never mangadex.org (the API filters them, specs 6.3).
// States: `loading` (placeholders), the links, or `labels.empty` when there is none.
import { ExternalLink } from 'lucide-react';
import type { ComponentProps } from 'react';
import { useId } from 'react';

import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';
import { Skeleton } from '../../primitives/Skeleton/Skeleton.js';

export type OfficialLinkItem = {
  readonly key: string;
  /** Translated name of the site or edition (« Édition anglaise officielle », « Amazon »). */
  readonly label: string;
  readonly url: string;
  /** Domain of the link (« viz.com »), always shown. */
  readonly domain: string;
};

export type OfficialLinksLabels = {
  /** Heading (« Où lire »). */
  readonly title: string;
  readonly loading: string;
  /** No official link known. */
  readonly empty: string;
  /** Optional note under the list (« Liens saisis par la communauté MangaDex »). */
  readonly notice?: string;
};

export type OfficialLinksProps = Omit<ComponentProps<'section'>, 'children'> & {
  readonly labels: OfficialLinksLabels;
  readonly links: readonly OfficialLinkItem[];
  readonly loading?: boolean;
};

export function OfficialLinks({
  labels,
  links,
  loading = false,
  className,
  ...props
}: OfficialLinksProps) {
  const titleId = useId();
  return (
    <section
      data-slot="official-links"
      aria-labelledby={titleId}
      aria-busy={loading ? true : undefined}
      className={cn('flex flex-col gap-3', className)}
      {...props}
    >
      <h2 id={titleId} className="text-h3 text-text">
        {labels.title}
      </h2>
      {loading ? (
        <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">{labels.loading}</span>
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} aria-hidden className="h-10 w-full rounded-md" />
          ))}
        </div>
      ) : links.length === 0 ? (
        <p className="text-body text-text-muted">{labels.empty}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-1">
            {links.map((link) => (
              <li key={link.key}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                  className={cn(
                    'flex min-h-10 items-center gap-3 rounded-md px-2 py-1.5 hover:bg-surface-2',
                    focusRing,
                  )}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body-strong text-text">{link.label}</span>
                    <span data-slot="domain" className="truncate text-small text-text-muted">
                      {link.domain}
                    </span>
                  </span>
                  <ExternalLink aria-hidden className="size-4 shrink-0 text-text-muted" />
                </a>
              </li>
            ))}
          </ul>
          {labels.notice === undefined ? null : (
            <p className="text-caption text-text-muted">{labels.notice}</p>
          )}
        </>
      )}
    </section>
  );
}
