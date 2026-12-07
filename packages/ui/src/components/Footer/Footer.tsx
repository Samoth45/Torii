// Footer of every page (LEG-05): the legal pages (legal notice, privacy policy, terms, sources and
// attributions), at every width. Above the BottomTabBar on mobile: the page leaves room for it.
// Presentational: the caller passes the translated links.
import type { ComponentProps } from 'react';

import { focusRing } from '../../lib/focus.js';
import type { LinkComponent } from '../../lib/nav.js';
import { cn } from '../../lib/utils.js';

export type FooterLink = {
  readonly href: string;
  /** Translated label (« Mentions légales »). */
  readonly label: string;
};

export type FooterProps = Omit<ComponentProps<'footer'>, 'children'> & {
  readonly links: readonly FooterLink[];
  /** Accessible name of the list of links (« Informations légales »). */
  readonly label: string;
  readonly linkComponent?: LinkComponent;
};

export function Footer({
  links,
  label,
  linkComponent: Link = 'a',
  className,
  ...props
}: FooterProps) {
  return (
    <footer
      data-slot="footer"
      className={cn('border-t border-border px-4 py-6 md:px-8', className)}
      {...props}
    >
      <nav aria-label={label}>
        <ul className="flex flex-wrap gap-x-6 gap-y-1">
          {links.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className={cn(
                  'relative inline-block rounded-sm py-1 text-small text-text-muted touch-target hover:text-text hover:underline',
                  focusRing,
                )}
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </footer>
  );
}
