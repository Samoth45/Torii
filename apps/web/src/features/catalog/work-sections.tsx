'use client';
// Blocks shared by the work pages (anime T-309, manga T-310): a line of names and the tags, both
// collapsed past their limit with « Voir plus » (UI-12, limits in `list-limits.ts`).
import { Badge, ShowMoreButton, cn, focusRing, useShowMore } from '@torii/ui';
import type { ShowMoreLabels } from '@torii/ui';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';

import { LIST_LIMITS } from './list-limits';
import type { TagBadge } from './tag-links';

export function useShowMoreLabels(): ShowMoreLabels {
  const t = useTranslations('showMore');
  return { more: (count) => t('more', { count }), less: t('less') };
}

export type NameItem = {
  readonly key: string;
  readonly label: string;
  /** Page of the name (an author's works, CAT-05). Plain text without it. */
  readonly href?: string;
};

/** Studios, producers, authors or artists: the first names, then « +N » (UI-12). */
export function Names({ names }: { readonly names: readonly NameItem[] }) {
  const t = useTranslations('showMore');
  const format = useFormatter();
  const list = useShowMore(names, LIST_LIMITS.names);
  const items = list.visible.map((name) =>
    name.href === undefined ? (
      <span key={name.key}>{name.label}</span>
    ) : (
      <Link
        key={name.key}
        href={name.href}
        className={cn('rounded-sm underline underline-offset-2', focusRing)}
      >
        {name.label}
      </Link>
    ),
  );
  return (
    <>
      <span id={list.listId}>{format.list(items)}</span>
      {list.collapsible ? (
        <>
          {' '}
          <ShowMoreButton
            variant="inline"
            expanded={list.expanded}
            hiddenCount={list.hiddenCount}
            controls={list.listId}
            onToggle={list.toggle}
            labels={{
              more: (count) => t('others', { count }),
              less: t('less'),
              moreHint: t('othersHint'),
            }}
          />
        </>
      ) : null}
    </>
  );
}

/**
 * Genres and tags: one badge per tag group, each a link to the search on that group for the work's
 * media type (CAT-06, `tag-links.ts`). No tag: no block.
 */
export function Tags({
  title,
  tags,
}: {
  readonly title: string;
  readonly tags: readonly TagBadge[];
}) {
  const labels = useShowMoreLabels();
  const list = useShowMore(tags, LIST_LIMITS.tags);
  if (tags.length === 0) return null;
  return (
    <section aria-labelledby="tags" className="flex flex-col gap-2">
      <h2 id="tags" className="text-h3 text-text">
        {title}
      </h2>
      <ul id={list.listId} className="flex flex-wrap gap-2">
        {list.visible.map((tag) => (
          <li key={tag.key}>
            <Badge variant="secondary" asChild>
              <Link
                href={tag.href}
                className={cn('relative touch-target hover:bg-surface-3', focusRing)}
              >
                {tag.label}
              </Link>
            </Badge>
          </li>
        ))}
      </ul>
      {list.collapsible ? (
        <ShowMoreButton
          expanded={list.expanded}
          hiddenCount={list.hiddenCount}
          controls={list.listId}
          onToggle={list.toggle}
          labels={labels}
        />
      ) : null}
    </section>
  );
}
