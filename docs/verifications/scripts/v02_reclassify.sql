-- V-02 — E-15 : coût d'un reclassement complet du contenu adulte à chaque import.
-- À lancer après l'import de 2026-47 par les scripts de V-01 (schéma A + B, celui des specs 2.4).
-- Variable psql : :list (chemin serveur de V-02-adult-tags.json).
-- Le classement est une fonction pure de (tags, liste, corrections tirées de MAL, corrections manuelles),
-- recalculée pour toutes les œuvres du socle, dans les deux sens, et n'écrit que les lignes qui changent.
\timing off

-- Tables de specs 2.4 nécessaires (tag_classifications, catalog_corrections) + corrections par œuvre (E-14).
alter table app.works drop constraint works_content_rating_source_check;
alter table app.works add check (content_rating_source in ('tag','mal','mangadex','manual'));   -- E-14 : 'jikan' -> 'mal'

create table app.tag_classifications (
  source    text not null check (source in ('anime_dataset','mangadex')),
  tag       text not null,
  category  text not null check (category in ('genre','theme','demographic','format','other')),
  adult     text check (adult in ('erotica','pornographic')),
  label_fr  text, label_en text,
  primary key (source, tag)
);
create table app.catalog_corrections (
  id         bigint generated always as identity primary key,
  work_id    uuid not null references app.works(id),
  field      text not null,
  value      jsonb,
  reason     text not null,
  created_at timestamptz not null default now()
);
create table app.adult_overrides (       -- work_overrides de la liste (E-14), clé source:valeur
  source         text not null,
  value          text not null,
  classification text check (classification in ('erotica','pornographic')),   -- null = non marqué
  primary key (source, value)
);

create temp table v02_list as select pg_read_file(:'list')::jsonb as j;
insert into app.tag_classifications (source, tag, category, adult)
select t ->> 'source', t ->> 'tag', 'other', t ->> 'classification'
from v02_list, jsonb_array_elements(j -> 'tags') t;
-- les autres tags du socle existent aussi dans la table (sans classement adulte), comme en production
insert into app.tag_classifications (source, tag, category)
select distinct 'anime_dataset', t, 'other' from app.anime_dataset_entries, unnest(tags) t
on conflict do nothing;
insert into app.adult_overrides
select o ->> 'source', o ->> 'value', o ->> 'classification'
from v02_list, jsonb_array_elements(j -> 'work_overrides') o;
analyze app.tag_classifications; analyze app.adult_overrides;

select count(*) as tag_rows, count(adult) as adult_tags from app.tag_classifications;
select count(*) as overrides,
       count(distinct e.work_id) as works_matched
from app.adult_overrides o join app.external_ids e on e.source = o.source and e.value = o.value;

-- La requête de reclassement mesurée. Priorité : correction manuelle > correction de la liste > tags.
-- Chaque source de décision est calculée une seule fois (jointures), puis comparée à l'état actuel.
create function app.v02_reclassify() returns table (written int) language sql as $$
  with porn as (select array_agg(tag) as a from app.tag_classifications
                 where source = 'anime_dataset' and adult = 'pornographic'),
       ero  as (select array_agg(tag) as a from app.tag_classifications
                 where source = 'anime_dataset' and adult = 'erotica'),
       ov   as (select distinct on (x.work_id) x.work_id, o.classification
                  from app.adult_overrides o
                  join app.external_ids x on x.source = o.source and x.value = o.value
                 order by x.work_id, o.classification nulls first),
       man  as (select distinct on (work_id) work_id, value ->> 'classification' as classification
                  from app.catalog_corrections where field = 'adult'
                 order by work_id, created_at desc),
       target as (
         select w.id,
                case when man.work_id is not null then coalesce(man.classification, 'none')
                     when ov.work_id  is not null then coalesce(ov.classification, 'none')
                     when e.tags && porn.a then 'pornographic'
                     when e.tags && ero.a  then 'erotica'
                     else 'none' end as cls,
                case when man.work_id is not null then 'manual'
                     when ov.work_id  is not null then 'mal' end as forced_src
           from app.works w
           join app.anime_dataset_entries e on e.work_id = w.id
           cross join porn cross join ero
           left join ov  on ov.work_id  = w.id
           left join man on man.work_id = w.id
          where w.origin = 'anime_dataset' and w.state in ('active','excluded')
       ),
       final as (
         select id,
                case when cls = 'pornographic' then 'excluded' else 'active' end as state,
                case when cls = 'erotica' then 'erotica' else 'safe' end as content_rating,
                case when cls = 'none' and forced_src is null then null
                     else coalesce(forced_src, 'tag') end as src
           from target
       ),
       upd as (
         update app.works w
            set state = f.state, content_rating = f.content_rating, content_rating_source = f.src, updated_at = now()
           from final f
          where w.id = f.id
            and (w.state, w.content_rating, w.content_rating_source) is distinct from (f.state, f.content_rating, f.src)
         returning 1
       )
  select count(*)::int from upd
$$;

-- Variante sans filtre « is distinct from » (réécrit toutes les lignes) : pour comparer le WAL.
create function app.v02_reclassify_all() returns table (written int) language sql as $$
  update app.works w set updated_at = now()
   where w.origin = 'anime_dataset' and w.state in ('active','excluded')
  returning 1
$$;

create table app.v02_runs (scenario text, written int, ms numeric, wal_bytes numeric,
                           excluded int, erotica int);

create function app.v02_run(label text, fn text) returns void language plpgsql as $$
declare t0 timestamptz; l0 pg_lsn; n int;
begin
  l0 := pg_current_wal_insert_lsn(); t0 := clock_timestamp();
  execute format('select sum(written) from app.%I()', fn) into n;
  insert into app.v02_runs values (label, n,
    round(extract(epoch from clock_timestamp() - t0) * 1000, 1),
    pg_wal_lsn_diff(pg_current_wal_insert_lsn(), l0),
    (select count(*) from app.works where origin = 'anime_dataset' and state = 'excluded'),
    (select count(*) from app.works where origin = 'anime_dataset' and content_rating = 'erotica'));
end $$;
