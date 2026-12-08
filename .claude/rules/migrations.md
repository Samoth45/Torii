---
paths:
  - "packages/db/**"
---

- Schema `app` only; tables plural, snake_case; timestamps `*_at` (timestamptz), dates `*_on`.
- Expand/contract: add first, switch code, remove in a later migration. Never rename or drop
  a column used by the deployed code.
- Every new table holding user data gets RLS (`enable` + `force`) with an `app_api` owner policy
  and an `app_jobs` maintenance policy, plus a test proving isolation.
- Synchronized fields need a `<field>_at` column (ADR-011) and the table a `version` column.
- Dataset tables (`anime_dataset_*`, including `anime_dataset_scores` (D-38), and the work tables
  `anime_dataset_load_*`) are written only by `app_import` and never modified by our corrections
  (ODbL, ADR-016): corrections go to `catalog_corrections` or `works`.
- `anime_tmdb_links` (D-41): `wikidata` and `mapping` rows come from `app_import`, `search` rows
  from the API; rows from the TMDB API are revalidated after 5 months and purged after 6 (`tmdb_fetched_at`).
- No grant to `anon` or `authenticated` on `public`, `app` or `drizzle` (D-42).
- Use the `new-migration` skill.
