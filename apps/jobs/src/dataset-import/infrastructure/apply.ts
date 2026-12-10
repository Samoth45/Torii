// Step 4 of specs 6.5: the differences planned by `planDifferences` written in the catalog, in
// the same transaction. Only the changes are written: an unchanged entry gets no new row version
// (SRC-01 CA3), only its score when the rounded value changed.
import { sql } from 'drizzle-orm';
import type { DbTransaction } from '@torii/db';

const DATASET_SOURCE = 'anime_dataset';

/** Lines whose entry is written (new, changed and reactivated works). */
const rewritten = sql`select work_id from import_lines where kind <> 'unchanged'`;

const textArray = (key: string) =>
  sql`array(select jsonb_array_elements_text(coalesce(l.payload -> ${key}, '[]'::jsonb)))`;

/** Writes the plan; returns the rows of `anime_dataset_scores` written. */
export const applyDifferences = async (tx: DbTransaction, release: string): Promise<number> => {
  await tx.execute(sql`
    insert into app.works (id, media_type, origin, state)
    select work_id, 'anime', ${DATASET_SOURCE}, 'active' from import_lines where kind = 'new'`);
  await tx.execute(sql`
    update app.works set state = 'active', updated_at = now()
    where id in (select work_id from import_lines where reactivated)`);
  await tx.execute(sql`
    update app.works w
    set state = case when g.merged_into is null then 'retired' else 'merged' end,
        merged_into = g.merged_into, updated_at = now()
    from import_gone g where w.id = g.work_id`);

  // Merged works hand their `dataset` ids to the surviving work before the ids of the lines are
  // written, otherwise `unique (media_type, source, value)` blocks the insert (V-01).
  await tx.execute(sql`
    update app.external_ids e set work_id = g.merged_into
    from import_gone g
    where e.work_id = g.work_id and g.merged_into is not null
      and e.origin = 'dataset' and e.media_type = 'anime'`);
  // The `dataset` ids the release gives, each to one work (the first line, should two lines
  // share an id).
  await tx.execute(sql`
    create temp table import_ids on commit drop as
    select distinct on (source, value) work_id, source, value
    from (
      select il.work_id, il.line_no, split_part(sid, ':', 1) as source,
        substr(sid, strpos(sid, ':') + 1) as value
      from import_lines il
      join app.anime_dataset_load_entries l on l.line_no = il.line_no
      cross join lateral unnest(l.source_ids) sid
    ) ids
    order by source, value, line_no`);
  await tx.execute(sql`alter table import_ids add primary key (source, value)`);
  // Ids a rewritten work no longer has, and ids the release gives to another work (split).
  await tx.execute(sql`
    delete from app.external_ids e
    where e.origin = 'dataset' and e.media_type = 'anime'
      and (e.work_id in (${rewritten})
           or exists (select 1 from import_ids i where i.source = e.source and i.value = e.value))
      and not exists (select 1 from import_ids i
                      where i.source = e.source and i.value = e.value and i.work_id = e.work_id)`);
  await tx.execute(sql`
    insert into app.external_ids (work_id, media_type, source, value, origin)
    select i.work_id, 'anime', i.source, i.value, 'dataset' from import_ids i
    where not exists (select 1 from app.external_ids e
                      where e.media_type = 'anime' and e.source = i.source and e.value = i.value)
    on conflict (media_type, source, value) do nothing`);

  await tx.execute(sql`
    insert into app.anime_dataset_entries (work_id, default_title, type, episodes, status, season,
      year, picture_url, thumbnail_url, duration_seconds, sources, synonyms, tags, studios,
      producers, related_urls, fingerprint, release)
    select il.work_id, l.payload ->> 'title', l.payload ->> 'type',
      (l.payload ->> 'episodes')::int, l.payload ->> 'status',
      l.payload -> 'animeSeason' ->> 'season', (l.payload -> 'animeSeason' ->> 'year')::int,
      l.payload ->> 'picture', l.payload ->> 'thumbnail',
      case when l.payload -> 'duration' ->> 'unit' = 'SECONDS'
           then (l.payload -> 'duration' ->> 'value')::int end,
      l.sources, ${textArray('synonyms')}, ${textArray('tags')}, ${textArray('studios')},
      ${textArray('producers')}, ${textArray('relatedAnime')}, l.fingerprint, ${release}
    from import_lines il join app.anime_dataset_load_entries l on l.line_no = il.line_no
    where il.kind <> 'unchanged'
    on conflict (work_id) do update set
      default_title = excluded.default_title, type = excluded.type,
      episodes = excluded.episodes, status = excluded.status, season = excluded.season,
      year = excluded.year, picture_url = excluded.picture_url,
      thumbnail_url = excluded.thumbnail_url, duration_seconds = excluded.duration_seconds,
      sources = excluded.sources, synonyms = excluded.synonyms, tags = excluded.tags,
      studios = excluded.studios, producers = excluded.producers,
      related_urls = excluded.related_urls, fingerprint = excluded.fingerprint,
      release = excluded.release`);

  // Scores of every line, updated in place only when the rounded value changed (D-38).
  const [scores] = await tx.execute<{ written: number }>(sql`
    with line_scores as (
      select il.work_id,
        round((l.payload -> 'score' ->> 'arithmeticGeometricMean')::numeric, 2) as score
      from import_lines il join app.anime_dataset_load_entries l on l.line_no = il.line_no
    ),
    removed as (
      delete from app.anime_dataset_scores s using line_scores ls
      where s.work_id = ls.work_id and ls.score is null
      returning 1
    ),
    upserted as (
      insert into app.anime_dataset_scores (work_id, score)
      select work_id, score from line_scores where score is not null
      on conflict (work_id) do update set score = excluded.score
      where app.anime_dataset_scores.score is distinct from excluded.score
      returning 1
    )
    select ((select count(*) from removed) + (select count(*) from upserted))::int as written`);

  // Title search of the rewritten works: the title first, then the synonyms (2.4).
  await tx.execute(sql`delete from app.anime_title_search where work_id in (${rewritten})`);
  await tx.execute(sql`
    insert into app.anime_title_search (work_id, title, title_norm, is_default)
    select work_id, default_title, app.normalize(default_title), true
    from app.anime_dataset_entries where work_id in (${rewritten})`);
  await tx.execute(sql`
    insert into app.anime_title_search (work_id, title, title_norm, is_default)
    select e.work_id, s.title, app.normalize(s.title), false
    from app.anime_dataset_entries e cross join lateral unnest(e.synonyms) s(title)
    where e.work_id in (${rewritten})
    on conflict (work_id, title_norm) do nothing`);

  return scores?.written ?? 0;
};

/**
 * Tag frequencies over the active works and corpus size (D-35), rows written only on change.
 * After the adult classification, which decides which works are active (D-39).
 */
export const refreshTagFrequencies = async (tx: DbTransaction): Promise<void> => {
  await tx.execute(sql`
    create temp table import_tag_counts on commit drop as
    select t.tag, count(distinct e.work_id)::int as work_count
    from app.anime_dataset_entries e
    join app.works w on w.id = e.work_id and w.state = 'active'
    cross join lateral unnest(e.tags) t(tag)
    group by t.tag`);
  await tx.execute(sql`
    delete from app.tag_frequencies f
    where f.source = ${DATASET_SOURCE}
      and not exists (select 1 from import_tag_counts c where c.tag = f.tag)`);
  await tx.execute(sql`
    insert into app.tag_frequencies (source, tag, work_count)
    select ${DATASET_SOURCE}, tag, work_count from import_tag_counts
    on conflict (source, tag) do update set work_count = excluded.work_count
    where app.tag_frequencies.work_count <> excluded.work_count`);
  await tx.execute(sql`
    insert into app.tag_corpus (source, work_count)
    select ${DATASET_SOURCE}, count(*)::int
    from app.anime_dataset_entries e
    join app.works w on w.id = e.work_id and w.state = 'active'
    on conflict (source) do update set work_count = excluded.work_count
    where app.tag_corpus.work_count <> excluded.work_count`);
};
