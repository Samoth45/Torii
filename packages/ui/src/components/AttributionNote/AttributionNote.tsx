// Credit of the sources of a page (CAT-08, LEG-04): one line per source, translated by the caller
// (« Synopsis et images : TMDB »), and a link to the Sources and attributions page. Plain text, no
// logo: the TMDB logo belongs to the Sources page (V-09 § 5.1).
import type { ComponentProps } from 'react';

import { focusRing } from '../../lib/focus.js';
import type { LinkComponent } from '../../lib/nav.js';
import { cn } from '../../lib/utils.js';

export type AttributionNoteProps = Omit<ComponentProps<'section'>, 'children'> & {
  /** Accessible name of the section (« Sources des données »). */
  readonly label: string;
  /** Translated credits, one per source shown on the page. */
  readonly credits: readonly string[];
  /** Link to the Sources and attributions page. */
  readonly sources?: { readonly href: string; readonly label: string };
  readonly linkComponent?: LinkComponent;
};

export function AttributionNote({
  label,
  credits,
  sources,
  linkComponent: Link = 'a',
  className,
  ...props
}: AttributionNoteProps) {
  if (credits.length === 0) return null;
  return (
    <section
      data-slot="attribution-note"
      aria-label={label}
      className={cn('flex flex-col gap-1 text-caption text-text-muted', className)}
      {...props}
    >
      <ul className="flex flex-col gap-1">
        {credits.map((credit) => (
          <li key={credit}>{credit}</li>
        ))}
      </ul>
      {sources === undefined ? null : (
        <Link
          href={sources.href}
          className={cn('w-fit rounded-sm text-text underline underline-offset-2', focusRing)}
        >
          {sources.label}
        </Link>
      )}
    </section>
  );
}
