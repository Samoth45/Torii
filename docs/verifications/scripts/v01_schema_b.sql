-- V-01 — piste B (à appliquer après v01_schema.sql et v01_schema_a.sql) : les 5 tables filles du socle
-- deviennent des colonnes text[] de anime_dataset_entries. Les valeurs restent telles quelles (ADR-016),
-- relations comprises (URLs d'origine).
drop table app.anime_dataset_synonyms, app.anime_dataset_tags, app.anime_dataset_studios,
           app.anime_dataset_producers, app.anime_dataset_relations;

alter table app.anime_dataset_entries
  add column synonyms      text[] not null default '{}',
  add column tags          text[] not null default '{}',
  add column studios       text[] not null default '{}',
  add column producers     text[] not null default '{}',
  add column related_urls  text[] not null default '{}';

create function app.normalize_array(t text[]) returns text[]
  language sql immutable parallel safe
  as $$ select array(select app.normalize(x) from unnest(t) x) $$;

create index on app.anime_dataset_entries using gin (tags);                              -- filtres, candidats recos
create index on app.anime_dataset_entries using gin (app.normalize_array(studios));      -- remplace normalize(studio)
