// Titles of a work (LANG-02, ADR-014, design system « Titres d'œuvres »): the main title in
// `body-strong` / `text`, then the default title in `small` / `text-muted`, unless identical.
// `card`: main title on two lines at most, `row`: one line each. Ellipsis beyond.
import type { ComponentProps, ReactNode } from 'react';

import { cn } from '../../lib/utils.js';
import { resolveWorkTitle } from './work-title.js';
import type { Locale, WorkTitles } from './work-title.js';

export type WorkTitleProps = Omit<ComponentProps<'div'>, 'children'> & {
  readonly titles: WorkTitles;
  readonly locale: Locale;
  readonly layout?: 'card' | 'row';
  /** Wraps the main title, e.g. in the link to the work page (WorkCard, WorkRow). */
  readonly renderMain?: (main: string) => ReactNode;
};

export function WorkTitle({
  titles,
  locale,
  layout = 'card',
  renderMain,
  className,
  ...props
}: WorkTitleProps) {
  const { main, secondary } = resolveWorkTitle(titles, locale);
  return (
    <div data-slot="work-title" className={cn('flex min-w-0 flex-col', className)} {...props}>
      <span
        data-slot="work-title-main"
        className={cn(
          'text-body-strong text-text',
          layout === 'card' ? 'line-clamp-2 break-words' : 'truncate',
        )}
      >
        {renderMain ? renderMain(main) : main}
      </span>
      {secondary === null ? null : (
        <span data-slot="work-title-default" className="truncate text-small text-text-muted">
          {secondary}
        </span>
      )}
    </div>
  );
}
