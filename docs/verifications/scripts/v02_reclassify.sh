#!/usr/bin/env bash
# V-02 — E-15 : mesure du reclassement complet du contenu adulte (Postgres 17 jetable, Docker).
# Usage : v02_reclassify.sh <dossier_parent_des_releases> <dossier_verifications> <sortie.csv> <sortie_plan.txt>
#   <parent>/data-2026-47/anime-offline-database.jsonl et <parent>/pgio/dead.tsv (fichiers de V-01) ;
#   <dossier_verifications> contient V-02-adult-tags.json (copie de apps/jobs/data/adult-tags.json depuis T-303) et scripts/.
# Le conteneur est supprimé à la fin.
set -euo pipefail
PARENT="$1"; VERIF="$2"; OUT="$3"; PLAN="$4"; NAME=v02-pg
SCRIPTS="$VERIF/scripts"
export MSYS_NO_PATHCONV=1

docker rm -f "$NAME" >/dev/null 2>&1 || true
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=v02 -v "$PARENT:/data:ro" -v "$VERIF:/v02:ro" postgres:17 \
  -c autovacuum=off -c max_wal_size=4GB >/dev/null
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
until docker exec "$NAME" pg_isready -U postgres -q; do sleep 1; done
sleep 2
psql() { docker exec -i "$NAME" psql -U postgres -v ON_ERROR_STOP=1 -q "$@"; }

# Import de 2026-47 selon le modèle des specs (pistes A + B de V-01).
psql < "$SCRIPTS/v01_schema.sql"
psql < "$SCRIPTS/v01_schema_a.sql"
psql < "$SCRIPTS/v01_schema_b.sql"
psql -c "create table app.v01_wal (label text, bytes numeric)"
psql -v jsonl=/data/data-2026-47/anime-offline-database.jsonl -v dead=/data/pgio/dead.tsv -v fp_mode=noscore \
  < "$SCRIPTS/v01_load.sql"
psql -v release=2026-47 -v variant_a=true -v variant_b=true < "$SCRIPTS/v01_apply.sql"
psql -c "truncate app.anime_dataset_load_entries, app.anime_dataset_load_dead" -c "vacuum (analyze)"

psql -v list=/v02/V-02-adult-tags.json < "$SCRIPTS/v02_reclassify.sql"
psql -c "vacuum (analyze)"

run() { psql -c "select app.v02_run('$1', '$2')"; }
run "1 premier classement (toutes les œuvres à safe/active)" v02_reclassify
psql -c "vacuum (analyze) app.works"
for i in 1 2 3 4 5; do run "2 semaine sans changement #$i" v02_reclassify; done
psql -c "update app.tag_classifications set adult = 'erotica' where source = 'anime_dataset' and tag = 'borderline porn'"
run "3 liste v2 : borderline porn classé erotica" v02_reclassify
psql -c "update app.tag_classifications set adult = null where source = 'anime_dataset' and tag = 'borderline porn'"
run "4 retour à la liste v1" v02_reclassify
psql -c "insert into app.catalog_corrections (work_id, field, value, reason)
         select e.work_id, 'adult', '{\"classification\": null}', 'test V-02' from app.external_ids e
          where e.source = 'mal' and e.value = '35120'"
run "5 correction manuelle (Devilman: Crybaby non marqué)" v02_reclassify
psql -c "vacuum (analyze) app.works"
run "6 variante sans filtre : toutes les lignes réécrites" v02_reclassify_all

# Plan d'exécution du cas courant (aucune ligne à écrire), via auto_explain.
psql -c "vacuum (analyze) app.works"
psql -c "load 'auto_explain'" -c "set auto_explain.log_min_duration = 0" -c "set auto_explain.log_nested_statements = on" \
     -c "set auto_explain.log_analyze = on" -c "set auto_explain.log_buffers = on" -c "set auto_explain.log_level = notice" \
     -c "select * from app.v02_reclassify()" > "$PLAN" 2>&1 || true

psql -c "\copy (select * from app.v02_runs) to stdout with csv header" > "$OUT"
psql -At -c "select 'version: ' || version()" >> "$PLAN"
psql -At -c "select 'works: ' || count(*) || ' lignes, ' || pg_size_pretty(pg_total_relation_size('app.works')) from app.works" >> "$PLAN"
echo ok
