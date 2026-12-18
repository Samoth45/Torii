'use client';
// Related works of a work page (CAT-04): cover, title and kind of relation (« Suite · Anime »). A
// work of the catalog links to its page (CA1). A work outside the catalog is plain text, never a
// broken link (CA2). No relation: nothing is rendered (CAT-01 CA1, no empty block). Over `limit`,
// the first works and « Voir plus » (UI-12).
import type { ComponentProps } from 'react';
import { useId } from 'react';

import { focusRing } from '../../lib/focus.js';
import type { LinkComponent } from '../../lib/nav.js';
import { cn } from '../../lib/utils.js';
import { CoverImage } from '../CoverImage/CoverImage.js';
import { ShowMoreButton, useShowMore } from '../ShowMore/ShowMore.js';
import type { ShowMoreLabels } from '../ShowMore/ShowMore.js';

export type RelationItem = {
  readonly key: string;
  /** Title to show, already resolved (LANG-02) or the source's name for a work outside the catalog. */
  readonly title: string;
  /** Translated kind and media (« Suite · Manga »), or the media alone when the kind is unknown. */
  readonly description: string;
  /** Page of the related work, only when it is in the catalog. */
  readonly href?: string | undefined;
  /** Missing (outside the catalog, no image): neutral fallback (CAT-03 CA2). */
  readonly coverUrl?: string | null | undefined;
};

export type RelationListProps = Omit<ComponentProps<'section'>, 'title' | 'children'> & {
  /** Translated heading (« Œuvres liées »). */
  readonly title: string;
  readonly items: readonly RelationItem[];
  readonly linkComponent?: LinkComponent;
  /** Works shown before « Voir plus » (UI-12). Without it, all of them. */
  readonly limit?: number;
  /** Needed with `limit`. */
  readonly showMoreLabels?: ShowMoreLabels;
};

export function RelationList({
  title,
  items,
  linkComponent: Link = 'a',
  limit,
  showMoreLabels,
  className,
  ...props
}: RelationListProps) {
  const titleId = useId();
  const list = useShowMore(items, showMoreLabels === undefined ? undefined : limit);
  if (items.length === 0) return null;
  return (
    <section
      data-slot="relation-list"
      aria-labelledby={titleId}
      className={cn('flex flex-col gap-3', className)}
      {...props}
    >
      <h2 id={titleId} className="text-h3 text-text">
        {title}
      </h2>
      <ul id={list.listId} className="grid gap-3 md:grid-cols-2">
        {list.visible.map((item) => (
          <li key={item.key} className="flex min-w-0 items-center gap-3">
            <CoverImage src={item.coverUrl} size="thumbnail" />
            <div className="flex min-w-0 flex-col">
              {item.href === undefined ? (
                <span className="truncate text-body-strong text-text">{item.title}</span>
              ) : (
                <Link
                  href={item.href}
                  className={cn(
                    'truncate rounded-sm text-body-strong text-text hover:text-brand-text',
                    focusRing,
                  )}
                >
                  {item.title}
                </Link>
              )}
              <span className="truncate text-small text-text-muted">{item.description}</span>
            </div>
          </li>
        ))}
      </ul>
      {list.collapsible && showMoreLabels !== undefined ? (
        <ShowMoreButton
          expanded={list.expanded}
          hiddenCount={list.hiddenCount}
          controls={list.listId}
          onToggle={list.toggle}
          labels={showMoreLabels}
        />
      ) : null}
    </section>
  );
}
