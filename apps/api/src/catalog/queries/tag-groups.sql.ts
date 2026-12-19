// Tag groups of the dataset (T-313, specs 2.4 and 4.3), read in `tag_classifications`: what a key
// of `genres` or `exclude` stands for. A key matches the raw tags of its group and the raw tag of
// the same name: a tag alone is the key of its own group, and a tag outside the list stays a filter.
import { sql } from 'drizzle-orm';
import type { Db } from '@torii/db';

const DATASET_SOURCE = 'anime_dataset';

export interface TagExpansion {
  /** Raw tags a work may carry to match the key, the key itself included. */
  readonly tags: readonly string[];
  /** Kept for exclusions: ignored in `genres` (4.3). */
  readonly excludeOnly: boolean;
}

export type TagExpansions = ReadonlyMap<string, TagExpansion>;

/** The expansion of a key, the raw tag of that name alone when no group has this key. */
export const expansionOf = (expansions: TagExpansions, key: string): TagExpansion => {
  const group = expansions.get(key);
  if (group === undefined) return { tags: [key], excludeOnly: false };
  return { tags: [...new Set([key, ...group.tags])], excludeOnly: group.excludeOnly };
};

/** The groups of these keys, one indexed read (`source, group_key`). */
export const readTagExpansions = async (
  db: Db,
  keys: readonly string[],
): Promise<TagExpansions> => {
  if (keys.length === 0) return new Map();
  const rows = await db.execute<{ key: string; tags: string[]; exclude_only: boolean }>(sql`
    select group_key as key, array_agg(tag order by tag) as tags, bool_or(exclude_only) as exclude_only
    from app.tag_classifications
    where source = ${DATASET_SOURCE}
      and group_key in (${sql.join(
        keys.map((key) => sql`${key}`),
        sql`, `,
      )})
    group by group_key`);
  return new Map(rows.map((row) => [row.key, { tags: row.tags, excludeOnly: row.exclude_only }]));
};
