// Step 3 of specs 6.5: the differences between the loaded release (work tables) and the catalog,
// computed in SQL into temporary tables dropped at the end of the transaction. Reads the catalog only.
import { sql } from 'drizzle-orm';
import type { DbTransaction } from '@torii/db';

import type { DifferenceCounts } from '../application/ports.js';

/**
 * Creates, for the current transaction:
 * - `import_lines (line_no, work_id, kind, reactivated)`: every loaded line with its work; `kind`
 *   is `new` (a work id is drawn now), `changed` (fingerprint differs, or a `retired` work found
 *   again, then `reactivated`) or `unchanged`;
 * - `import_gone (work_id, merged_into)`: dataset works without a line, `merged` when
 *   `merged_into` is set, otherwise `retired`.
 */
export const planDifferences = async (tx: DbTransaction): Promise<void> => {
  // Pairs (line, work) sharing at least one `source:value` with a `dataset` identifier.
  await tx.execute(sql`
    create temp table import_pairs on commit drop as
    select l.line_no, e.work_id, count(*)::int as shared
    from app.anime_dataset_load_entries l
    cross join lateral unnest(l.source_ids) sid
    join app.external_ids e
      on e.origin = 'dataset' and e.media_type = 'anime'
     and e.source = split_part(sid, ':', 1) and e.value = substr(sid, strpos(sid, ':') + 1)
    group by l.line_no, e.work_id`);
  // A line matching several works (the dataset merged them): the oldest work gets the line.
  await tx.execute(sql`
    create temp table import_line_work on commit drop as
    select distinct on (p.line_no) p.line_no, p.work_id
    from import_pairs p join app.works w on w.id = p.work_id
    order by p.line_no, w.created_at, w.id`);
  // Several lines for one work (the dataset split it): the work follows the line sharing a MAL id
  // with it, otherwise the one sharing the most identifiers. The other lines become new works.
  await tx.execute(sql`
    create temp table import_assign on commit drop as
    select distinct on (lw.work_id) lw.work_id, lw.line_no
    from import_line_work lw
    join app.anime_dataset_load_entries l on l.line_no = lw.line_no
    join import_pairs p on p.line_no = lw.line_no and p.work_id = lw.work_id
    order by lw.work_id,
      exists (select 1 from app.external_ids x
              where x.work_id = lw.work_id and x.media_type = 'anime' and x.origin = 'dataset'
                and x.source = 'mal' and x.value = any (l.mal_ids)) desc,
      p.shared desc, lw.line_no`);
  await tx.execute(sql`
    create temp table import_lines on commit drop as
    select l.line_no,
      coalesce(a.work_id, gen_random_uuid()) as work_id,
      case when a.work_id is null then 'new'
           when w.state = 'retired' or d.fingerprint is distinct from l.fingerprint then 'changed'
           else 'unchanged' end as kind,
      coalesce(w.state = 'retired', false) as reactivated
    from app.anime_dataset_load_entries l
    left join import_assign a on a.line_no = l.line_no
    left join app.works w on w.id = a.work_id
    left join app.anime_dataset_entries d on d.work_id = a.work_id`);
  await tx.execute(sql`alter table import_lines add primary key (line_no)`);
  // Works of the dataset without a line: merged into the work of a live line that carries one of
  // their identifiers (the line sharing the most), otherwise retired.
  await tx.execute(sql`
    create temp table import_gone on commit drop as
    select w.id as work_id, m.work_id as merged_into
    from app.works w
    left join lateral (
      select il.work_id from import_pairs p join import_lines il on il.line_no = p.line_no
      where p.work_id = w.id order by p.shared desc, p.line_no limit 1
    ) m on true
    where w.origin = 'anime_dataset' and w.state in ('active', 'excluded')
      and not exists (select 1 from import_assign a where a.work_id = w.id)`);
};

export const countDifferences = async (tx: DbTransaction): Promise<DifferenceCounts> => {
  const rows = await tx.execute<Record<keyof DifferenceCounts, number>>(sql`
    select
      (select count(*)::int from import_lines where kind = 'new') as "added",
      (select count(*)::int from import_lines where kind = 'changed') as "changed",
      (select count(*)::int from import_lines where kind = 'unchanged') as "unchanged",
      (select count(*)::int from import_gone where merged_into is not null) as "merged",
      (select count(*)::int from import_gone where merged_into is null) as "retired",
      (select count(*)::int from import_gone g
        where g.merged_into is null and exists (
          select 1 from app.external_ids e
          join app.anime_dataset_load_dead d on d.source = e.source and d.raw = e.value
          where e.work_id = g.work_id and e.origin = 'dataset')) as "retiredConfirmedDead",
      (select count(*)::int from import_lines where reactivated) as "reactivated"`);
  const [counts] = rows;
  if (counts === undefined) throw new Error('No difference counts');
  return counts;
};
