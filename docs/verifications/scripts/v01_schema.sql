-- V-01 — schéma jetable pour mesurer l'espace (copie des tables de specs 2.4 utiles à l'import).
-- Ce n'est PAS la migration de production : pas de rôles, pas de RLS, pas de Drizzle.
-- Une seule entorse aux specs, signalée dans la note : anime_dataset_load_dead a une clé
-- (source, raw) car `raw` seul n'est pas unique entre fichiers de dead entries (écart E-05).
create extension if not exists pg_trgm;
create extension if not exists unaccent;
create extension if not exists pgcrypto;
create schema app;

create function app.normalize(t text) returns text
  language sql immutable parallel safe
  as $$ select lower(public.unaccent('public.unaccent'::regdictionary, t)) $$;

create table app.media_types (
  code text primary key,
  unit text not null check (unit in ('episode','chapter','volume')),
  label_fr text not null, label_en text not null
);
insert into app.media_types values ('anime','episode','Anime','Anime'), ('manga','chapter','Manga','Manga');

create table app.works (
  id                    uuid primary key,
  media_type            text not null references app.media_types(code),
  origin                text not null check (origin in ('anime_dataset','mangadex')),
  state                 text not null default 'active'
                        check (state in ('active','retired','merged','excluded')),
  merged_into           uuid references app.works(id),
  content_rating        text not null default 'safe'
                        check (content_rating in ('safe','suggestive','erotica')),
  content_rating_source text check (content_rating_source in ('tag','jikan','mangadex','manual')),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check ((state = 'merged') = (merged_into is not null))
);
create index on app.works (media_type, state);

create table app.anime_dataset_entries (
  work_id          uuid primary key references app.works(id),
  default_title    text not null,
  type             text,
  episodes         int,
  status           text,
  season           text,
  year             int,
  picture_url      text,
  thumbnail_url    text,
  duration_seconds int,
  score            numeric(5,2),
  sources          text[] not null,
  fingerprint      text not null,
  release          text not null
);
create index on app.anime_dataset_entries (year, season);
create index on app.anime_dataset_entries (type);
create index on app.anime_dataset_entries (status);
create index on app.anime_dataset_entries (score desc nulls last);

create table app.anime_dataset_synonyms  (work_id uuid references app.anime_dataset_entries(work_id) on delete cascade, synonym  text not null, primary key (work_id, synonym));
create table app.anime_dataset_tags      (work_id uuid references app.anime_dataset_entries(work_id) on delete cascade, tag      text not null, primary key (work_id, tag));
create table app.anime_dataset_studios   (work_id uuid references app.anime_dataset_entries(work_id) on delete cascade, studio   text not null, primary key (work_id, studio));
create table app.anime_dataset_producers (work_id uuid references app.anime_dataset_entries(work_id) on delete cascade, producer text not null, primary key (work_id, producer));
create table app.anime_dataset_relations (work_id uuid references app.anime_dataset_entries(work_id) on delete cascade, url      text not null, primary key (work_id, url));
create index on app.anime_dataset_tags (tag);
create index on app.anime_dataset_studios (app.normalize(studio));

create unlogged table app.anime_dataset_load_entries (
  line_no     int primary key,
  sources     text[] not null,
  source_ids  text[] not null,
  mal_id      text,
  fingerprint text not null,
  payload     jsonb not null
);
create index on app.anime_dataset_load_entries using gin (source_ids);
create unlogged table app.anime_dataset_load_dead (
  source    text not null,           -- écart E-05 : ajouté pour rendre la clé unique
  raw       text not null,
  source_id text,
  primary key (source, raw)
);

create table app.anime_title_search (
  work_id    uuid not null references app.works(id) on delete cascade,
  title      text not null,
  title_norm text not null,
  is_default boolean not null,
  primary key (work_id, title_norm)
);
create index anime_title_trgm on app.anime_title_search using gin (title_norm gin_trgm_ops);
create index anime_title_fts  on app.anime_title_search using gin (to_tsvector('simple', title_norm));

create table app.tag_frequencies (source text not null, tag text not null, work_count int not null, primary key (source, tag));
create table app.tag_corpus (source text primary key, work_count int not null);

create table app.external_ids (
  work_id    uuid not null references app.works(id) on delete cascade,
  media_type text not null references app.media_types(code),
  source     text not null check (source in ('mal','anilist','anidb','kitsu','anime_planet','anisearch',
                  'livechart','simkl','ann','animecountdown','mangadex','mangaupdates','tmdb','wikidata')),
  value      text not null,
  origin     text not null check (origin in ('dataset','mangadex','import','mapping','search','manual')),
  verified   boolean not null default true,
  created_at timestamptz not null default now(),
  unique (media_type, source, value)
);
create index on app.external_ids (work_id);

-- table des motifs d'URL établie par V-01 (vérifiée par v01_url_patterns.py)
create table app.v01_url_patterns (source text primary key, pattern text not null);
insert into app.v01_url_patterns values
 ('mal',            '^https://myanimelist\.net/anime/(\d+)$'),
 ('anilist',        '^https://anilist\.co/anime/(\d+)$'),
 ('anidb',          '^https://anidb\.net/anime/(\d+)$'),
 ('kitsu',          '^https://kitsu\.app/anime/(\d+)$'),
 ('anime_planet',   '^https://anime-planet\.com/anime/([a-z0-9-]+)$'),
 ('anisearch',      '^https://anisearch\.com/anime/(\d+)$'),
 ('livechart',      '^https://livechart\.me/anime/(\d+)$'),
 ('simkl',          '^https://simkl\.com/anime/(\d+)$'),
 ('ann',            '^https://animenewsnetwork\.com/encyclopedia/anime\.php\?id=(\d+)$'),
 ('animecountdown', '^https://animecountdown\.com/(\d+)$');

-- mesure : taille totale (table + index + TOAST) par table
create view app.v01_sizes as
select c.relname,
       c.relpersistence = 'u' as unlogged,
       pg_total_relation_size(c.oid) as total_bytes,
       pg_relation_size(c.oid) as heap_bytes,
       pg_indexes_size(c.oid) as index_bytes,
       pg_total_relation_size(c.oid) - pg_relation_size(c.oid) - pg_indexes_size(c.oid) as toast_bytes
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'app' and c.relkind = 'r';

create table app.v01_measure (label text, relname text, total_bytes bigint, at timestamptz default clock_timestamp());
create function app.v01_snap(lbl text) returns void language sql as $$
  insert into app.v01_measure (label, relname, total_bytes)
  select lbl, relname, total_bytes from app.v01_sizes where relname not like 'v01_%'
  union all select lbl, '__database__', pg_database_size(current_database())
$$;
create table app.v01_counts (release text, new_count int, modified int, unchanged int,
                             merged int, retired int, external_id_conflicts int);
