// Adult classification of the dataset, step 4 of specs 6.5 (D-39, V-02 § 9): the versioned list
// replaces the adult columns of `tag_classifications` and the rows of `adult_overrides`, then one
// `update … from` classifies every dataset work (`active` and `excluded`) in both directions and
// writes only the works whose `(state, content_rating, content_rating_source)` changes.
// Priority: manual correction > override of the list > tags. Two overrides reaching the same work
// (an entry with two MAL ids): the strictest wins, pornographic > erotica > not marked (SRC-05 CA1).
import { sql } from 'drizzle-orm';
import type { DbTransaction } from '@torii/db';

import type { AdultList } from '../application/adult-list.js';
import type { ClassificationCounts } from '../application/ports.js';

const DATASET_SOURCE = 'anime_dataset';

/** Writes the list in `tag_classifications` and `adult_overrides`, only the rows that change. */
export const loadAdultList = async (tx: DbTransaction, list: AdultList): Promise<void> => {
  const tags = sql`jsonb_to_recordset(${JSON.stringify(list.tags)}::jsonb)
    as t(tag text, classification text)`;
  const overrides = sql`jsonb_to_recordset(${JSON.stringify(list.overrides)}::jsonb)
    as o(source text, value text, classification text, rule text, note text)`;

  await tx.execute(sql`
    update app.tag_classifications c set adult = null
    where c.source = ${DATASET_SOURCE} and c.adult is not null
      and not exists (select 1 from ${tags} where t.tag = c.tag)`);
  // A tag not classified yet gets the category `other` until our tag classification comes.
  await tx.execute(sql`
    insert into app.tag_classifications (source, tag, category, adult)
    select ${DATASET_SOURCE}, t.tag, 'other', t.classification from ${tags}
    on conflict (source, tag) do update set adult = excluded.adult
    where app.tag_classifications.adult is distinct from excluded.adult`);

  await tx.execute(sql`
    delete from app.adult_overrides a
    where not exists (select 1 from ${overrides} where o.source = a.source and o.value = a.value)`);
  await tx.execute(sql`
    insert into app.adult_overrides (source, value, classification, rule, note)
    select o.source, o.value, o.classification, o.rule, o.note from ${overrides}
    on conflict (source, value) do update set
      classification = excluded.classification, rule = excluded.rule, note = excluded.note
    where (app.adult_overrides.classification, app.adult_overrides.rule, app.adult_overrides.note)
      is distinct from (excluded.classification, excluded.rule, excluded.note)`);
};

/** Classifies every dataset work by the loaded list and the manual corrections. */
export const classifyWorks = async (tx: DbTransaction): Promise<ClassificationCounts> => {
  const [written] = await tx.execute<{ count: number }>(sql`
    with porn as (
      select coalesce(array_agg(tag), '{}') as tags from app.tag_classifications
      where source = ${DATASET_SOURCE} and adult = 'pornographic'
    ),
    ero as (
      select coalesce(array_agg(tag), '{}') as tags from app.tag_classifications
      where source = ${DATASET_SOURCE} and adult = 'erotica'
    ),
    list_override as (
      select distinct on (x.work_id) x.work_id, o.classification
      from app.adult_overrides o
      join app.external_ids x on x.media_type = 'anime' and x.source = o.source and x.value = o.value
      order by x.work_id,
        case o.classification when 'pornographic' then 0 when 'erotica' then 1 else 2 end
    ),
    manual as (
      select distinct on (work_id) work_id, value ->> 'classification' as classification
      from app.catalog_corrections where field = 'adult'
      order by work_id, created_at desc, id desc
    ),
    target as (
      select w.id,
        case when m.work_id is not null then coalesce(m.classification, 'none')
             when lo.work_id is not null then coalesce(lo.classification, 'none')
             when e.tags && porn.tags then 'pornographic'
             when e.tags && ero.tags then 'erotica'
             else 'none' end as classification,
        case when m.work_id is not null then 'manual'
             when lo.work_id is not null then 'mal' end as forced_source
      from app.works w
      join app.anime_dataset_entries e on e.work_id = w.id
      cross join porn cross join ero
      left join list_override lo on lo.work_id = w.id
      left join manual m on m.work_id = w.id
      where w.origin = ${DATASET_SOURCE} and w.state in ('active', 'excluded')
    ),
    final as (
      select id,
        case when classification = 'pornographic' then 'excluded' else 'active' end as state,
        case when classification = 'erotica' then 'erotica' else 'safe' end as content_rating,
        case when classification = 'none' and forced_source is null then null
             else coalesce(forced_source, 'tag') end as content_rating_source
      from target
    ),
    written as (
      update app.works w
      set state = f.state, content_rating = f.content_rating,
        content_rating_source = f.content_rating_source, updated_at = now()
      from final f
      where w.id = f.id
        and (w.state, w.content_rating, w.content_rating_source)
          is distinct from (f.state, f.content_rating, f.content_rating_source)
      returning 1
    )
    select count(*)::int as count from written`);

  const [unmatched] = await tx.execute<{ count: number }>(sql`
    select count(*)::int as count from app.adult_overrides o
    where not exists (select 1 from app.external_ids x
                      where x.media_type = 'anime' and x.source = o.source and x.value = o.value)`);

  return { reclassified: written?.count ?? 0, unmatchedOverrides: unmatched?.count ?? 0 };
};
