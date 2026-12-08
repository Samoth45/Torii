#!/usr/bin/env bash
# V-01 — pilote de mesure jetable : Postgres 17 dans Docker, import de plusieurs releases réelles.
# Usage : v01_measure.sh <dossier_parent_des_releases> <dossier_scripts> [specs|a|ab]
#   specs : modèle de specs 2.4 tel quel ; a : piste A (score hors empreinte, table à part) ;
#   ab : pistes A + B (listes du socle en colonnes text[]).
#   <parent>/data-<release>/anime-offline-database.jsonl ; dead entries : <parent>/pgio/dead.tsv.
#   Résultats : <parent>/pgio/<variante>-{measure,counts,score-counts,wal}.csv
# L'autovacuum est coupé pour des mesures reproductibles ; un VACUUM explicite entre deux imports
# simule un autovacuum qui a eu le temps de passer pendant la semaine.
# Le conteneur reste en place à la fin (pour des requêtes complémentaires) : docker rm -f v01-pg.
set -euo pipefail
PARENT="$1"; SCRIPTS="$2"; VARIANT="${3:-specs}"; NAME=v01-pg
RELEASES=(2026-44 2026-45 2026-46 2026-47)
export MSYS_NO_PATHCONV=1
case "$VARIANT" in
  a)  VA=true;  VB=false; FP=noscore ;;
  ab) VA=true;  VB=true;  FP=noscore ;;
  *)  VA=false; VB=false; FP=full ;;
esac

docker rm -f "$NAME" >/dev/null 2>&1 || true
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=v01 -v "$PARENT:/data:ro" postgres:17 \
  -c autovacuum=off -c max_wal_size=4GB >/dev/null
until docker exec "$NAME" pg_isready -U postgres -q; do sleep 1; done
sleep 2
psql() { docker exec -i "$NAME" psql -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
lsn() { psql -At -c "select pg_current_wal_insert_lsn()"; }
wal() { psql -c "insert into app.v01_wal values ('$1', pg_wal_lsn_diff(pg_current_wal_insert_lsn(), '$2'))"; }

psql < "$SCRIPTS/v01_schema.sql"
[ "$VA" = true ] && psql < "$SCRIPTS/v01_schema_a.sql"
[ "$VB" = true ] && psql < "$SCRIPTS/v01_schema_b.sql"
psql -c "create table app.v01_wal (label text, bytes numeric)"
psql -c "select app.v01_snap('0 : base vide (schéma créé)')"

import() { # $1 = fichier jsonl (chemin serveur), $2 = étiquette
  local start; start=$(lsn)
  psql -v jsonl="$1" -v dead="/data/pgio/dead.tsv" -v fp_mode="$FP" < "$SCRIPTS/v01_load.sql"
  psql -c "select app.v01_snap('$2 : tables de travail chargées')"
  local mid; mid=$(lsn)
  psql -v release="$2" -v variant_a="$VA" -v variant_b="$VB" < "$SCRIPTS/v01_apply.sql"
  wal "$2 : WAL de la transaction" "$mid"
  wal "$2 : WAL de tout l import" "$start"
  psql -c "select app.v01_snap('$2 : après commit, tables de travail pleines')"
  psql -c "truncate app.anime_dataset_load_entries, app.anime_dataset_load_dead"
  psql -c "vacuum (analyze)"
  psql -c "select app.v01_snap('$2 : après vacuum')"
}

for r in "${RELEASES[@]}"; do import "/data/data-$r/anime-offline-database.jsonl" "$r"; done

# pire cas : toutes les lignes de 2026-47 « modifiées » (ex. changement de format de l'empreinte)
psql -c "update app.anime_dataset_entries set fingerprint = 'forced'" -c "vacuum (analyze) app.anime_dataset_entries"
psql -c "select app.v01_snap('pire cas : avant')"
import "/data/data-2026-47/anime-offline-database.jsonl" "worst-case"

out() { psql -c "\copy ($1) to stdout with csv header" > "$PARENT/pgio/$VARIANT-$2.csv"; }
out "select * from app.v01_measure order by at, relname" measure
out "select * from app.v01_counts" counts
out "select * from app.v01_wal" wal
[ "$VA" = true ] && out "select * from app.v01_score_counts" score-counts
psql -At -c "select version()" > "$PARENT/pgio/version.txt"
echo "ok $VARIANT"
