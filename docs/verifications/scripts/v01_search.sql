-- V-01 — piste D : ce que l'index FTS apporte par rapport aux seuls trigrammes, sur anime_title_search réel.
-- Jetable : la requête de production sera écrite par T-304. Seuils pg_trgm par défaut
-- (similarity 0,3 ; word_similarity 0,6). Cibles repérées par leur identifiant MAL du socle.
\set ON_ERROR_STOP on
\pset footer off

create or replace function pg_temp.s_fts(q text) returns table (work_id uuid, score real) language sql stable as $$
  select s.work_id, max(ts_rank(to_tsvector('simple', s.title_norm), plainto_tsquery('simple', app.normalize(q))))
  from app.anime_title_search s
  where to_tsvector('simple', s.title_norm) @@ plainto_tsquery('simple', app.normalize(q)) group by 1 $$;
create or replace function pg_temp.s_fts_prefix(q text) returns table (work_id uuid, score real) language sql stable as $$
  select s.work_id, max(ts_rank(to_tsvector('simple', s.title_norm), tq))
  from app.anime_title_search s,
       lateral (select to_tsquery('simple', string_agg(quote_literal(w) || ':*', ' & ')) tq
                from regexp_split_to_table(app.normalize(q), '\s+') w where w <> '') x
  where to_tsvector('simple', s.title_norm) @@ tq group by 1 $$;
create or replace function pg_temp.s_sim(q text) returns table (work_id uuid, score real) language sql stable as $$
  select s.work_id, max(similarity(s.title_norm, app.normalize(q)))
  from app.anime_title_search s where s.title_norm % app.normalize(q) group by 1 $$;
create or replace function pg_temp.s_word(q text) returns table (work_id uuid, score real) language sql stable as $$
  select s.work_id, max(word_similarity(app.normalize(q), s.title_norm))
  from app.anime_title_search s where app.normalize(q) <% s.title_norm group by 1 $$;
create or replace function pg_temp.s_like(q text) returns table (work_id uuid, score real) language sql stable as $$
  select s.work_id, max(similarity(s.title_norm, app.normalize(q)))
  from app.anime_title_search s where s.title_norm like '%' || app.normalize(q) || '%' group by 1 $$;
-- trigrammes seuls, combinés : sous-chaîne OU similarité de mots
create or replace function pg_temp.s_trgm(q text) returns table (work_id uuid, score real) language sql stable as $$
  select work_id, max(score) from (select * from pg_temp.s_like(q) union all select * from pg_temp.s_word(q)) u group by 1 $$;
-- plein texte + trigrammes (ADR-013)
create or replace function pg_temp.s_both(q text) returns table (work_id uuid, score real) language sql stable as $$
  select work_id, max(score) from (select work_id, 1 + score as score from pg_temp.s_fts(q) union all select * from pg_temp.s_trgm(q)) u group by 1 $$;

create temp table cases (id int, q text, mal text, what text);
insert into cases values
 (1,  'death note',          '1535',  'titre exact'),
 (2,  'steins gate',         '9253',  'ponctuation (Steins;Gate)'),
 (3,  'gate steins',         '9253',  'mots inversés'),
 (4,  'attack on titan',     '16498', 'titre anglais (synonyme)'),
 (5,  'shingeki kyojin',     '16498', 'mot manquant (no)'),
 (6,  'naruto shipuden',     '1735',  'faute (une lettre en moins)'),
 (7,  'cowboy bebob',        '1',     'faute (une lettre changée)'),
 (8,  'frieren',             '52991', 'un mot d''un titre long'),
 (9,  'kimets',              '38000', 'début de mot (saisie en cours)'),
 (10, 'k',                   '14467', 'requête d''une lettre'),
 (11, '進撃の巨人',             '16498', 'japonais'),
 (12, 'fullmetal alchemist', '5114',  'requête qui renvoie beaucoup d''œuvres'),
 (13, 'l''attaque des titans','16498', 'titre français (si synonyme)'),
 (14, 'titans attaque',      '16498', 'mots inversés, français');

create temp table targets as
select c.*, e.work_id as target, d.default_title
from cases c
join app.external_ids e on e.origin = 'dataset' and e.source = 'mal' and e.value = c.mal
join app.anime_dataset_entries d on d.work_id = e.work_id;

create or replace function pg_temp.rank_of(fn text, q text, target uuid, out rnk int, out n int) language plpgsql as $$
begin
  execute format('select (select r from (select work_id, row_number() over (order by score desc, work_id) r from %s($1)) x where work_id = $2), (select count(*) from %s($1))', fn, fn)
    into rnk, n using q, target;
end $$;

\echo '== Rang de l''œuvre attendue (vide = absente) / nombre d''œuvres renvoyées'
select t.id, t.q, t.what, t.default_title,
       (pg_temp.rank_of('pg_temp.s_fts', t.q, t.target)).*  as fts,
       (pg_temp.rank_of('pg_temp.s_fts_prefix', t.q, t.target)).rnk as fts_prefix_rank,
       (pg_temp.rank_of('pg_temp.s_sim', t.q, t.target)).rnk  as sim_rank,
       (pg_temp.rank_of('pg_temp.s_word', t.q, t.target)).rnk as word_rank,
       (pg_temp.rank_of('pg_temp.s_like', t.q, t.target)).rnk as like_rank,
       (pg_temp.rank_of('pg_temp.s_trgm', t.q, t.target)).*  as trgm,
       (pg_temp.rank_of('pg_temp.s_both', t.q, t.target)).*  as both_
from targets t order by t.id;

\echo '== Synonymes présents pour les cas 4, 13, 14'
select t.id, s.title from targets t join app.anime_title_search s on s.work_id = t.target
where t.id in (4) and (s.title_norm like '%titan%' or s.title_norm like '%attaque%') order by 1, 2;

create or replace function pg_temp.ms(fn text, q text) returns numeric language plpgsql as $$
declare t0 timestamptz; best numeric := null; dummy bigint;
begin
  for i in 1..5 loop
    t0 := clock_timestamp();
    execute format('select count(*) from %s($1)', fn) into dummy using q;
    best := least(coalesce(best, 1e9), extract(epoch from clock_timestamp() - t0) * 1000);
  end loop;
  return round(best, 1);
end $$;

\echo '== Temps (ms, meilleur de 5) avec l''index FTS'
select t.id, t.q, pg_temp.ms('pg_temp.s_fts', t.q) fts, pg_temp.ms('pg_temp.s_trgm', t.q) trgm, pg_temp.ms('pg_temp.s_both', t.q) both_
from targets t where t.id in (1, 3, 6, 8, 10, 12) order by t.id;

drop index app.anime_title_fts;
\echo '== Temps (ms) de la même recherche plein texte SANS index FTS'
select t.id, t.q, pg_temp.ms('pg_temp.s_fts', t.q) fts_sans_index, pg_temp.ms('pg_temp.s_both', t.q) both_sans_index
from targets t where t.id in (1, 3, 8, 12) order by t.id;
