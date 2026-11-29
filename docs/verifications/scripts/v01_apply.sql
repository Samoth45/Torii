-- V-01 — étapes 3 et 4 de 6.5 (différences + transaction unique), version SQL jetable et SIMPLIFIÉE :
-- elle reproduit les écritures (donc l'espace et les tuples morts), pas toute la logique métier
-- (pas de classement adulte, pas de modifications.jsonl, pas de job_runs).
-- Variable psql : :release (ex. '2026-47').
\set ON_ERROR_STOP on
begin;

-- 3. rattachement : paires (ligne, œuvre) par égalité d'au moins un source_id
create temp table v01_pairs on commit drop as
select l.line_no, e.work_id, count(*) as shared
from app.anime_dataset_load_entries l
cross join lateral unnest(l.source_ids) sid
join app.external_ids e
  on e.origin = 'dataset' and e.media_type = 'anime'
 and e.source = split_part(sid, ':', 1) and e.value = substr(sid, strpos(sid, ':') + 1)
group by 1, 2;

-- une ligne -> plusieurs œuvres : l'œuvre la plus ancienne reçoit la ligne
create temp table v01_line_work on commit drop as
select distinct on (p.line_no) p.line_no, p.work_id
from v01_pairs p join app.works w on w.id = p.work_id
order by p.line_no, w.created_at, w.id;

-- plusieurs lignes -> une œuvre : même identifiant MAL, sinon le plus de source_ids partagés
create temp table v01_assign on commit drop as
select distinct on (lw.work_id) lw.work_id, lw.line_no
from v01_line_work lw
join app.anime_dataset_load_entries l using (line_no)
join v01_pairs p on p.line_no = lw.line_no and p.work_id = lw.work_id
order by lw.work_id,
         exists (select 1 from app.external_ids x
                 where x.work_id = lw.work_id and x.source = 'mal' and x.value = l.mal_id) desc,
         p.shared desc, lw.line_no;

create temp table v01_write (line_no int primary key, work_id uuid not null, is_new boolean not null) on commit drop;
insert into v01_write
select a.line_no, a.work_id, false
from v01_assign a
join app.anime_dataset_entries d on d.work_id = a.work_id
join app.anime_dataset_load_entries l on l.line_no = a.line_no
where d.fingerprint <> l.fingerprint;                                   -- modifiées
insert into v01_write
select l.line_no, gen_random_uuid(), true
from app.anime_dataset_load_entries l
where not exists (select 1 from v01_assign a where a.line_no = l.line_no); -- nouvelles

-- disparues : fusionnées (présentes dans une paire mais non retenues) ou retirées
create temp table v01_merged on commit drop as
select distinct on (p.work_id) p.work_id, lw.work_id as into_id
from v01_pairs p join v01_line_work lw using (line_no)
where not exists (select 1 from v01_assign a where a.work_id = p.work_id)
order by p.work_id, lw.work_id;
create temp table v01_retired on commit drop as
select w.id as work_id from app.works w
where w.origin = 'anime_dataset' and w.state = 'active'
  and not exists (select 1 from v01_pairs p where p.work_id = w.id);

-- 4. application
-- modifiées : remplacement de l'entrée, des tables filles, des identifiants dataset et de l'index de titres
delete from app.anime_title_search s using v01_write w where s.work_id = w.work_id and not w.is_new;
delete from app.external_ids e using v01_write w where e.work_id = w.work_id and not w.is_new and e.origin = 'dataset';
delete from app.anime_dataset_entries d using v01_write w where d.work_id = w.work_id and not w.is_new; -- cascade filles
update app.works x set updated_at = now() from v01_write w where x.id = w.work_id and not w.is_new;

insert into app.works (id, media_type, origin)
select work_id, 'anime', 'anime_dataset' from v01_write where is_new;

\if :variant_b
-- piste A + B : pas de score, listes en colonnes text[]
insert into app.anime_dataset_entries
select w.work_id, j ->> 'title', j ->> 'type', (j ->> 'episodes')::int, j ->> 'status',
       j -> 'animeSeason' ->> 'season', (j -> 'animeSeason' ->> 'year')::int,
       j ->> 'picture', j ->> 'thumbnail', (j -> 'duration' ->> 'value')::int,
       l.sources, l.fingerprint, :'release',
       array(select jsonb_array_elements_text(j -> 'synonyms')),
       array(select jsonb_array_elements_text(j -> 'tags')),
       array(select jsonb_array_elements_text(j -> 'studios')),
       array(select jsonb_array_elements_text(j -> 'producers')),
       array(select jsonb_array_elements_text(j -> 'relatedAnime'))
from v01_write w join app.anime_dataset_load_entries l using (line_no), lateral (select l.payload as j) x;
\elif :variant_a
insert into app.anime_dataset_entries
select w.work_id, j ->> 'title', j ->> 'type', (j ->> 'episodes')::int, j ->> 'status',
       j -> 'animeSeason' ->> 'season', (j -> 'animeSeason' ->> 'year')::int,
       j ->> 'picture', j ->> 'thumbnail', (j -> 'duration' ->> 'value')::int,
       l.sources, l.fingerprint, :'release'
from v01_write w join app.anime_dataset_load_entries l using (line_no), lateral (select l.payload as j) x;
\else
insert into app.anime_dataset_entries
select w.work_id, j ->> 'title', j ->> 'type', (j ->> 'episodes')::int, j ->> 'status',
       j -> 'animeSeason' ->> 'season', (j -> 'animeSeason' ->> 'year')::int,
       j ->> 'picture', j ->> 'thumbnail', (j -> 'duration' ->> 'value')::int,
       round((j -> 'score' ->> 'arithmeticGeometricMean')::numeric, 2),
       l.sources, l.fingerprint, :'release'
from v01_write w join app.anime_dataset_load_entries l using (line_no), lateral (select l.payload as j) x;
\endif

\if :variant_b
\else
insert into app.anime_dataset_synonyms  select w.work_id, v from v01_write w join app.anime_dataset_load_entries l using (line_no), jsonb_array_elements_text(l.payload -> 'synonyms') v;
insert into app.anime_dataset_tags      select w.work_id, v from v01_write w join app.anime_dataset_load_entries l using (line_no), jsonb_array_elements_text(l.payload -> 'tags') v;
insert into app.anime_dataset_studios   select w.work_id, v from v01_write w join app.anime_dataset_load_entries l using (line_no), jsonb_array_elements_text(l.payload -> 'studios') v;
insert into app.anime_dataset_producers select w.work_id, v from v01_write w join app.anime_dataset_load_entries l using (line_no), jsonb_array_elements_text(l.payload -> 'producers') v;
insert into app.anime_dataset_relations select w.work_id, v from v01_write w join app.anime_dataset_load_entries l using (line_no), jsonb_array_elements_text(l.payload -> 'relatedAnime') v;
\endif

-- identifiants dataset ; un conflit d'unicité est compté (pas résolu) : voir la note
create temp table v01_ext_wanted on commit drop as
select w.work_id, split_part(sid, ':', 1) as source, substr(sid, strpos(sid, ':') + 1) as value
from v01_write w join app.anime_dataset_load_entries l using (line_no), unnest(l.source_ids) sid;
insert into app.external_ids (work_id, media_type, source, value, origin)
select work_id, 'anime', source, value, 'dataset' from v01_ext_wanted
on conflict (media_type, source, value) do nothing;

insert into app.anime_title_search (work_id, title, title_norm, is_default)
select w.work_id, l.payload ->> 'title', app.normalize(l.payload ->> 'title'), true
from v01_write w join app.anime_dataset_load_entries l using (line_no)
on conflict do nothing;
insert into app.anime_title_search (work_id, title, title_norm, is_default)
select w.work_id, v, app.normalize(v), false
from v01_write w join app.anime_dataset_load_entries l using (line_no), jsonb_array_elements_text(l.payload -> 'synonyms') v
on conflict do nothing;

\if :variant_a
-- piste A : scores des lignes écrites (nouvelles/modifiées) insérés ; pour les inchangées,
-- mise à jour sur place uniquement si la valeur arrondie change
create temp table v01_score_new on commit drop as
select a.work_id, round((l.payload -> 'score' ->> 'arithmeticGeometricMean')::numeric, 2) as score,
       exists (select 1 from v01_write w where w.work_id = a.work_id) as rewritten
from (select work_id, line_no from v01_assign union all select work_id, line_no from v01_write where is_new) a
join app.anime_dataset_load_entries l using (line_no);
insert into app.anime_dataset_scores select work_id, score from v01_score_new where rewritten and score is not null;
with u as (
  update app.anime_dataset_scores s set score = n.score
  from v01_score_new n where s.work_id = n.work_id and not n.rewritten and n.score is not null and s.score <> n.score
  returning 1),
i as (
  insert into app.anime_dataset_scores
  select n.work_id, n.score from v01_score_new n
  where not n.rewritten and n.score is not null
    and not exists (select 1 from app.anime_dataset_scores s where s.work_id = n.work_id)
  returning 1),
d as (
  delete from app.anime_dataset_scores s using v01_score_new n
  where s.work_id = n.work_id and not n.rewritten and n.score is null
  returning 1)
insert into app.v01_score_counts
select :'release', (select count(*) from v01_score_new where rewritten and score is not null) + (select count(*) from i),
       (select count(*) from u), (select count(*) from d);
\endif

-- disparues
update app.works x set state = 'merged', merged_into = m.into_id, updated_at = now()
from v01_merged m where x.id = m.work_id and x.state = 'active';
update app.works x set state = 'retired', updated_at = now()
from v01_retired r where x.id = r.work_id;
delete from app.anime_title_search s
where s.work_id in (select work_id from v01_merged union all select work_id from v01_retired);

-- fréquences de tags (source anime_dataset)
delete from app.tag_frequencies where source = 'anime_dataset';
\if :variant_b
insert into app.tag_frequencies
select 'anime_dataset', t.tag, count(*) from app.anime_dataset_entries d cross join lateral unnest(d.tags) t(tag)
join app.works w on w.id = d.work_id and w.state = 'active' group by t.tag;
\else
insert into app.tag_frequencies
select 'anime_dataset', t.tag, count(*) from app.anime_dataset_tags t
join app.works w on w.id = t.work_id and w.state = 'active' group by t.tag;
\endif
insert into app.tag_corpus
select 'anime_dataset', count(*) from app.works where origin = 'anime_dataset' and state = 'active'
on conflict (source) do update set work_count = excluded.work_count;

insert into app.v01_counts
select :'release',
       (select count(*) from v01_write where is_new),
       (select count(*) from v01_write where not is_new),
       (select count(*) from v01_assign) - (select count(*) from v01_write where not is_new),
       (select count(*) from v01_merged),
       (select count(*) from v01_retired),
       (select count(*) from v01_ext_wanted) - (select count(*) from app.external_ids e
          join v01_write w on w.work_id = e.work_id where e.origin = 'dataset');

select app.v01_snap(:'release' || ' : dans la transaction, avant commit');
commit;
