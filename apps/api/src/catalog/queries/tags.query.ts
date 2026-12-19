// GET /tags (CAT-06, T-313, specs 2.4 and 4.3): the tag groups of a source with their category and
// French and English labels, in the order of the menus (genres first). Dataset: the groups of
// `tag_classifications`, then the tags of the active works outside the list, without label. MangaDex:
// the tags of `GET /manga/tag` (cache), French labels from the versioned file.
// Hidden tags never show; erotic tags only with `erotica=1`; pornographic tags never (DISC-07).
import { sql } from 'drizzle-orm';
import type { Db } from '@torii/db';
import { normalizeTag, ok } from '@torii/shared';
import type { Result, TagCategory, TagGroup, TagListQuery, TagListResponse } from '@torii/shared';

import type { MangaLookup, MangaSourceError, MangaTag } from '../../sources/index.js';
import { MANGADEX_TAG_LABELS } from './mangadex-tag-labels.js';

const DATASET_SOURCE = 'anime_dataset';

const CATEGORY_ORDER: Readonly<Record<TagCategory, number>> = {
  genre: 0,
  demographic: 1,
  format: 2,
  theme: 3,
  other: 4,
};

/** MangaDex groups to our categories (2.4): `content` (gore, sexual violence) is `other`. */
const MANGADEX_CATEGORIES: Readonly<Record<string, TagCategory>> = {
  genre: 'genre',
  theme: 'theme',
  format: 'format',
};

/**
 * The MangaDex tags as groups of one tag, keyed by the English name in the form of `normalizeTag`
 * (the key the search takes). A tag missing from the label file keeps its English name in French
 * and is reported, to complete the file.
 */
export const mangaTagGroups = (
  tags: readonly MangaTag[],
  onMissingLabel: (key: string) => void,
): TagGroup[] =>
  [...new Map(tags.map((tag) => [normalizeTag(tag.name), tag])).entries()]
    .map(([key, tag]) => {
      const label = MANGADEX_TAG_LABELS.get(key);
      if (label === undefined) onMissingLabel(key);
      return {
        key,
        category: MANGADEX_CATEGORIES[tag.group] ?? 'other',
        labelFr: label?.labelFr ?? tag.name,
        labelEn: tag.name,
        tags: [key],
        excludeOnly: label?.excludeOnly ?? false,
      };
    })
    .sort(
      (a, b) =>
        CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category] ||
        (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
    );

type GroupRow = {
  readonly key: string;
  readonly category: TagCategory;
  readonly label_fr: string | null;
  readonly label_en: string | null;
  readonly tags: string[];
  readonly exclude_only: boolean;
};

/**
 * Dataset groups. A tag is listed when not hidden and not adult, or erotic with `erotica`; a group
 * left without tag disappears. The raw tag named like a group key belongs to the group (search
 * expansion, `tag-groups.sql.ts`), so it is not listed again on its own.
 */
const datasetGroupsSql = (erotica: boolean) => {
  const allowed = sql`(c.adult is null or (c.adult = 'erotica' and ${erotica}))`;
  return sql`
    with grouped as (
      select c.group_key as key, c.tag, c.category, c.label_fr, c.label_en, c.exclude_only,
        coalesce(f.work_count, 0) as work_count
      from app.tag_classifications c
      left join app.tag_frequencies f on f.source = c.source and f.tag = c.tag
      where c.source = ${DATASET_SOURCE} and c.group_key is not null and not c.hidden and ${allowed}
    ),
    namesakes as (
      select g.key, f.tag, f.work_count
      from (select distinct key from grouped) g
      join app.tag_frequencies f on f.source = ${DATASET_SOURCE} and f.tag = g.key
      left join app.tag_classifications c on c.source = f.source and c.tag = f.tag
      where c.tag is null
    ),
    listed as (
      select key, min(category) as category, min(label_fr) as label_fr, min(label_en) as label_en,
        bool_or(exclude_only) as exclude_only,
        (select array_agg(t.tag order by t.work_count desc, t.tag) from (
           select g2.tag, g2.work_count from grouped g2 where g2.key = grouped.key
           union all select n.tag, n.work_count from namesakes n where n.key = grouped.key
         ) t) as tags,
        max(work_count) as weight
      from grouped group by key
    ),
    unlisted as (
      select f.tag as key, 'other' as category, null::text as label_fr, null::text as label_en,
        false as exclude_only, array[f.tag] as tags, f.work_count as weight
      from app.tag_frequencies f
      left join app.tag_classifications c on c.source = f.source and c.tag = f.tag
      where f.source = ${DATASET_SOURCE}
        and (c.tag is null or (c.group_key is null and not c.hidden and ${allowed}))
        and not exists (select 1 from listed l where l.key = f.tag)
    )
    select key, category, label_fr, label_en, tags, exclude_only from (
      select * from listed union all select * from unlisted
    ) g
    order by case category when 'genre' then 0 when 'demographic' then 1 when 'format' then 2
                           when 'theme' then 3 else 4 end,
      weight desc, key`;
};

export class TagGroupsQuery {
  constructor(
    private readonly db: Db,
    private readonly lookup: MangaLookup,
    private readonly onMissingLabel: (key: string) => void,
  ) {}

  async execute(query: TagListQuery): Promise<Result<TagListResponse, MangaSourceError>> {
    if (query.source === 'mangadex') {
      const tags = await this.lookup.tags();
      if ('error' in tags) return tags;
      return ok({ source: query.source, groups: mangaTagGroups(tags.value, this.onMissingLabel) });
    }
    const rows = await this.db.execute<GroupRow>(datasetGroupsSql(query.erotica));
    return ok({
      source: query.source,
      groups: rows.map((row) => ({
        key: row.key,
        category: row.category,
        labelFr: row.label_fr,
        labelEn: row.label_en,
        tags: row.tags,
        excludeOnly: row.exclude_only,
      })),
    });
  }
}
