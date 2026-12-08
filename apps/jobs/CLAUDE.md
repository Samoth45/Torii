# apps/jobs — scripts run by GitHub Actions

Weekly run (T-302): `src/main.ts` (`pnpm --filter @torii/jobs start`, needs a build) runs the
dataset import then the anime → TMDB mapping (`job_runs` rows `dataset_import` and `tmdb_mapping`),
from `.github/workflows/dataset-import.yml`. Variables in `src/config/env.ts`. It calls GitHub,
Wikidata and Anime-Lists: never from tests or CI. `modifications.jsonl` is T-905.

- `pnpm --filter @torii/jobs test:integration`: Testcontainers (`@torii/db/testing`). Fixtures of the
  dataset are synthetic (`test/fixtures/dataset/`, identifiers `9000xx`): never copy real lines.

- Owns the anime dataset import (`dataset-import/`, with its own `application/` and
  `infrastructure/`) and `job-check`. No NestJS here. Backups are not here: they live in the
  private `backups` repository.
- Database access only through `packages/db`; shared logic from `packages/domain` and
  `packages/shared`. Never import from `apps/api`.
- Every run writes a row in `job_runs` (start, end, status, counters, error) and exits non-zero on failure.
- Connect through the Supabase session pooler (port 5432, D-42) with the `app_import` role;
  never touch user tables.
- Dataset import (specs D-29, D-38, 6.5): stream the JSONL into the `anime_dataset_load_*` work
  tables, compute the differences in SQL, then apply only the changes in a single transaction.
  Never rewrite an unchanged entry; a failed run must leave the previous catalog intact. The
  fingerprint excludes `score`, which lives in `anime_dataset_scores` and is updated in place.
- Adult classification (D-39): from the versioned list `data/adult-tags.json` (tags + per-work
  `adult_overrides`), applied to every dataset work on each import, in both directions, writing
  only rows that change. Never call MAL during the import. Manual correction > list override > tags.
- Anime → TMDB mapping (D-41): loaded into `anime_tmdb_links` on every weekly run, in a transaction
  separate from the dataset one, from Wikidata (CC0) and Anime-Lists. The Anime-Lists file is never
  committed, never republished (outside `modifications.jsonl` and exports) and switched off by
  `TMDB_MAPPING_ANIME_LISTS`; test fixtures are synthetic. A failing source deletes none of its rows.
