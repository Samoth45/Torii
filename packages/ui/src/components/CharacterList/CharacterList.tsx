'use client';
// Characters and staff of a work page (CAT-07), from the enrichment. Names as the source writes them,
// with a translated detail (« Principal », « Réalisation »). A group without people is left out, and
// nothing is rendered without anyone (CAT-07 CA1: the section is absent, the page goes on). Over
// `limit`, each group shows its first people and its own « Voir plus » (UI-12).
import type { ComponentProps } from 'react';
import { useId } from 'react';

import { cn } from '../../lib/utils.js';
import { ShowMoreButton, useShowMore } from '../ShowMore/ShowMore.js';
import type { ShowMoreLabels } from '../ShowMore/ShowMore.js';

export type PersonItem = {
  readonly key: string;
  readonly name: string;
  /** Translated role, or the positions as the source writes them. */
  readonly detail: string;
};

export type PersonGroup = {
  readonly key: string;
  /** Translated heading of the group (« Personnages », « Staff »). */
  readonly title: string;
  readonly people: readonly PersonItem[];
};

export type CharacterListProps = Omit<ComponentProps<'section'>, 'title' | 'children'> & {
  /** Translated heading of the section (« Personnages et staff »). */
  readonly title: string;
  readonly groups: readonly PersonGroup[];
  /** People shown per group before « Voir plus » (UI-12). Without it, all of them. */
  readonly limit?: number;
  /** Needed with `limit`. */
  readonly showMoreLabels?: ShowMoreLabels;
};

function Group({
  group,
  limit,
  showMoreLabels,
}: {
  readonly group: PersonGroup;
  readonly limit: number | undefined;
  readonly showMoreLabels: ShowMoreLabels | undefined;
}) {
  const list = useShowMore(group.people, showMoreLabels === undefined ? undefined : limit);
  return (
    <div data-group={group.key} className="flex flex-col gap-2">
      <h3 className="text-body-strong text-text-muted">{group.title}</h3>
      <ul id={list.listId} className="grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2">
        {list.visible.map((person) => (
          <li key={person.key} className="flex min-w-0 flex-col">
            <span className="truncate text-body text-text">{person.name}</span>
            <span className="truncate text-small text-text-muted">{person.detail}</span>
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
    </div>
  );
}

export function CharacterList({
  title,
  groups,
  limit,
  showMoreLabels,
  className,
  ...props
}: CharacterListProps) {
  const titleId = useId();
  const shown = groups.filter((group) => group.people.length > 0);
  if (shown.length === 0) return null;
  return (
    <section
      data-slot="character-list"
      aria-labelledby={titleId}
      className={cn('flex flex-col gap-4', className)}
      {...props}
    >
      <h2 id={titleId} className="text-h3 text-text">
        {title}
      </h2>
      {shown.map((group) => (
        <Group key={group.key} group={group} limit={limit} showMoreLabels={showMoreLabels} />
      ))}
    </section>
  );
}
