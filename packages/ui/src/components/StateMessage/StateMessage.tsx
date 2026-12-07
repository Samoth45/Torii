// Shared layout of the screen states (UI-11, specs 7.3): an icon, a title, a text saying what happens
// and what to do (design system « Ton et contenu »), and the caller's action(s). `page` centers it in
// the screen, `inline` fits it in a section (a home row, a panel). EmptyState, ErrorState and
// OfflineState set the icon, the tone and the live region.
// Presentational: the caller passes the translated title, text and actions (Button, link).
import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { useId } from 'react';

import { cn } from '../../lib/utils.js';

export type StateMessageSize = 'page' | 'inline';

export type StateMessageProps = Omit<ComponentProps<'section'>, 'title' | 'children'> & {
  readonly title: string;
  readonly description?: string | undefined;
  /** Button(s) or link(s): « Réessayer », « Découvrir »… */
  readonly action?: ReactNode | undefined;
  readonly icon: LucideIcon;
  readonly tone?: 'neutral' | 'danger';
  readonly size?: StateMessageSize;
  /** Level of the title in the page outline (2 by default). */
  readonly headingLevel?: 2 | 3 | 4;
};

const headings = { 2: 'h2', 3: 'h3', 4: 'h4' } as const;

export function StateMessage({
  title,
  description,
  action,
  icon: Icon,
  tone = 'neutral',
  size = 'page',
  headingLevel = 2,
  className,
  ...props
}: StateMessageProps) {
  const titleId = useId();
  const Heading = headings[headingLevel];
  const page = size === 'page';
  return (
    <section
      data-slot="state-message"
      data-size={size}
      aria-labelledby={titleId}
      className={cn(
        'flex flex-col items-center text-center',
        page ? 'gap-4 px-4 py-12 md:py-16' : 'gap-3 rounded-lg border border-border px-4 py-6',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          'inline-flex items-center justify-center rounded-full bg-surface-2',
          page ? 'size-12' : 'size-10',
          tone === 'danger' ? 'text-danger' : 'text-text-muted',
        )}
      >
        <Icon className={page ? 'size-6' : 'size-5'} strokeWidth={1.75} />
      </span>
      <div className="flex max-w-(--measure-text) flex-col gap-1">
        <Heading id={titleId} className={cn('text-text', page ? 'text-h3' : 'text-body-strong')}>
          {title}
        </Heading>
        {description === undefined ? null : (
          <p className={cn('text-text-muted', page ? 'text-body' : 'text-small')}>{description}</p>
        )}
      </div>
      {action === undefined ? null : (
        <div className="flex flex-wrap items-center justify-center gap-2">{action}</div>
      )}
    </section>
  );
}
