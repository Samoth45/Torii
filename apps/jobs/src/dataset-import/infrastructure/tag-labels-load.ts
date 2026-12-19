// Tag labels of the dataset, step 4 of specs 6.5 (T-313, specs 2.4): the versioned list writes the
// group, hidden flag, category and labels of its tags in `tag_classifications`, only the rows that
// change. A tag that left the list returns to `other`, without group, labels or flags. The `adult`
// column belongs to the adult list (D-39) and is never touched here.
import { sql } from 'drizzle-orm';
import type { DbTransaction } from '@torii/db';

import type { TagLabels } from '../application/tag-labels.js';

const DATASET_SOURCE = 'anime_dataset';

/** Share of the active works above which a tag should have a label or be hidden (specs 2.4). */
export const FREQUENT_TAG_SHARE = 0.01;

interface TagRow {
  readonly tag: string;
  readonly category: string;
  readonly label_fr: string | null;
  readonly label_en: string | null;
  readonly group_key: string | null;
  readonly hidden: boolean;
  readonly exclude_only: boolean;
}

/** One row per raw tag: the group's category and labels, or `other` for a hidden tag. */
const rowsOf = (labels: TagLabels): TagRow[] => {
  const groups = new Map(labels.groups.map((group) => [group.key, group]));
  return labels.tags.map((entry) => {
    const group = entry.group === null ? undefined : groups.get(entry.group);
    return {
      tag: entry.tag,
      category: group?.category ?? 'other',
      label_fr: group?.labelFr ?? null,
      label_en: group?.labelEn ?? null,
      group_key: group?.key ?? null,
      hidden: entry.hidden,
      exclude_only: group?.excludeOnly ?? false,
    };
  });
};

export const loadTagLabels = async (tx: DbTransaction, labels: TagLabels): Promise<void> => {
  const rows = sql`jsonb_to_recordset(${JSON.stringify(rowsOf(labels))}::jsonb)
    as t(tag text, category text, label_fr text, label_en text, group_key text, hidden boolean,
         exclude_only boolean)`;

  await tx.execute(sql`
    update app.tag_classifications c
    set category = 'other', label_fr = null, label_en = null, group_key = null, hidden = false,
      exclude_only = false
    where c.source = ${DATASET_SOURCE}
      and (c.group_key is not null or c.hidden or c.exclude_only or c.label_fr is not null
           or c.label_en is not null or c.category <> 'other')
      and not exists (select 1 from ${rows} where t.tag = c.tag)`);
  await tx.execute(sql`
    insert into app.tag_classifications
      (source, tag, category, label_fr, label_en, group_key, hidden, exclude_only)
    select ${DATASET_SOURCE}, t.tag, t.category, t.label_fr, t.label_en, t.group_key, t.hidden,
      t.exclude_only
    from ${rows}
    on conflict (source, tag) do update set
      category = excluded.category, label_fr = excluded.label_fr, label_en = excluded.label_en,
      group_key = excluded.group_key, hidden = excluded.hidden, exclude_only = excluded.exclude_only
    where (app.tag_classifications.category, app.tag_classifications.label_fr,
           app.tag_classifications.label_en, app.tag_classifications.group_key,
           app.tag_classifications.hidden, app.tag_classifications.exclude_only)
      is distinct from (excluded.category, excluded.label_fr, excluded.label_en,
                        excluded.group_key, excluded.hidden, excluded.exclude_only)`);
};

/**
 * Tags of `tag_frequencies` carried by at least 1 % of the active works that have neither a group
 * nor `hidden`: the list needs completing after a dataset update. Read after the frequencies.
 */
export const countFrequentTagsUnlabeled = async (tx: DbTransaction): Promise<number> => {
  const [row] = await tx.execute<{ count: number }>(sql`
    select count(*)::int as count
    from app.tag_frequencies f
    join app.tag_corpus c on c.source = f.source
    where f.source = ${DATASET_SOURCE}
      and f.work_count >= ceil(c.work_count * ${FREQUENT_TAG_SHARE}::numeric)
      and not exists (
        select 1 from app.tag_classifications t
        where t.source = f.source and t.tag = f.tag and (t.group_key is not null or t.hidden))`);
  return row?.count ?? 0;
};
