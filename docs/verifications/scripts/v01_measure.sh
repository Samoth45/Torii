#!/usr/bin/env bash
# V-01 — pilote de mesure jetable : Postgres 17 dans Docker, import de plusieurs releases réelles.
# Usage : v01_measure.sh <dossier_parent_des_releases> <dossier_scripts>
#   <parent>/data-<release>/anime-offline-database.jsonl ; dead entries lues dans data-2026-47.
# L'autovacuum est coupé pour des mesures reproductibles ; un VACUUM explicite entre deux imports
# simule un autovacuum qui a eu le temps de passer pendant la semaine.
set -euo pipefail
PARENT="$1"; SCRIPTS="$2"; NAME=v01-pg
RELEASES=(2026-44 2026-45 2026-46 2026-47)
export MSYS_NO_PATHCONV=1

docker rm -f "$NAME" >/dev/null 2>&1 || true
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=v01 -v "$PARENT:/data:ro" postgres:17 \
  -c autovacuum=off -c max_wal_size=4GB >/dev/null
until docker exec "$NAME" pg_isready -U postgres -q; do sleep 1; done
sleep 2
psql() { docker exec -i "$NAME" psql -U postgres -v ON_ERROR_STOP=1 -q "$@"; }

psql < "$SCRIPTS/v01_schema.sql"
psql -c "select app.v01_snap('0 : base vide (schéma créé)')"

for r in "${RELEASES[@]}"; do
  psql -v jsonl="/data/data-$r/anime-offline-database.jsonl" -v dead="/data/pgio/dead.tsv" < "$SCRIPTS/v01_load.sql"
  psql -c "select app.v01_snap('$r : tables de travail chargées')"
  psql -v release="$r" < "$SCRIPTS/v01_apply.sql"
  psql -c "select app.v01_snap('$r : après commit, tables de travail pleines')"
  psql -c "truncate app.anime_dataset_load_entries, app.anime_dataset_load_dead"
  psql -c "select app.v01_snap('$r : tables de travail vidées, avant vacuum')"
  psql -c "vacuum (analyze)"
  psql -c "select app.v01_snap('$r : après vacuum')"
done

# pire cas : toutes les lignes de 2026-47 « modifiées » (ex. changement de format de l'empreinte)
psql -c "update app.anime_dataset_entries set fingerprint = 'forced'" -c "vacuum (analyze) app.anime_dataset_entries"
psql -c "select app.v01_snap('pire cas : avant')"
psql -v jsonl="/data/data-2026-47/anime-offline-database.jsonl" -v dead="/data/pgio/dead.tsv" < "$SCRIPTS/v01_load.sql"
psql -v release="worst-case" < "$SCRIPTS/v01_apply.sql"
psql -c "truncate app.anime_dataset_load_entries, app.anime_dataset_load_dead" -c "vacuum (analyze)"
psql -c "select app.v01_snap('pire cas : après vacuum')"

psql -c "\copy (select * from app.v01_measure order by at, relname) to stdout with csv header" > "$PARENT/pgio/measure.csv"
psql -c "\copy (select * from app.v01_counts) to stdout with csv header" > "$PARENT/pgio/counts.csv"
psql -At -c "select version()" > "$PARENT/pgio/version.txt"
echo "ok"
