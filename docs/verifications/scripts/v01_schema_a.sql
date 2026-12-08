-- V-01 — piste A (à appliquer après v01_schema.sql) : score hors de l'empreinte, dans sa propre table.
-- L'empreinte des lignes est alors calculée sans le champ `score` (v01_load.sql, fp_mode=noscore).
alter table app.anime_dataset_entries drop column score;   -- supprime aussi son index

create table app.anime_dataset_scores (
  work_id uuid primary key references app.anime_dataset_entries(work_id) on delete cascade,
  score   numeric(4,2) not null      -- score.arithmeticGeometricMean arrondi ; pas de ligne si absent
);
create index on app.anime_dataset_scores (score desc);

create table app.v01_score_counts (release text, inserted int, updated int, deleted int);
