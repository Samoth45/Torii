// Characters and staff of a work page (CAT-07), from the enrichment. Names as the source writes them,
// with a translated detail (« Principal », « Réalisation »). A group without people is left out, and
// nothing is rendered without anyone (CAT-07 CA1: the section is absent, the page goes on).
import type { ComponentProps } from 'react';
import { useId } from 'react';

import { cn } from '../../lib/utils.js';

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
};

export function CharacterList({ title, groups, className, ...props }: CharacterListProps) {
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
        <div key={group.key} className="flex flex-col gap-2">
          <h3 className="text-body-strong text-text-muted">{group.title}</h3>
          <ul className="grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2">
            {group.people.map((person) => (
              <li key={person.key} className="flex min-w-0 flex-col">
                <span className="truncate text-body text-text">{person.name}</span>
                <span className="truncate text-small text-text-muted">{person.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
