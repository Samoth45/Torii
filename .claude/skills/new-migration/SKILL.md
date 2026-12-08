---
name: new-migration
description: Add or change database tables with Drizzle in packages/db (schema, generated SQL, RLS, role grants, expand/contract, isolation test).
---

# Add or change database tables

Needs T-106 (Drizzle, schema `app`, roles). Before it, stop and say so.
Rules: `.claude/rules/migrations.md`. Model: `specs/tech/02-data-model.md` (read only the
sections of the tables concerned).

## 1. Design

- Check the table in `specs/tech/02-data-model.md`; if the specs do not describe it, stop and ask.
- Names from `specs/glossary.md`: plural snake_case tables, `*_at` timestamptz, `*_on` dates.
- Synchronized fields: one `<field>_at` column each and a `version` column (ADR-011).
- A change to an existing column: plan expand/contract. This PR only adds; the code switches;
  a later PR removes. Never rename or drop a column the deployed code uses.

## 2. Schema and SQL

1. Change the Drizzle schema in `packages/db/src/schema/` (schema `app`).
2. Generate the migration with the package's Drizzle script (`pnpm --filter @torii/db db:generate`,
   names set by T-106). Never edit the snapshots in `drizzle/meta/`.
3. Read the generated SQL line by line: types, defaults, indexes, no unexpected drop.
4. Add what drizzle-kit does not generate in a custom migration: RLS, policies, grants, functions.

## 3. Security

- User data table: `enable row level security` + `force row level security`; an owner policy
  `to app_api` using `user_id = app.current_app_user()`; a maintenance policy `to app_jobs`.
- Grants per role as listed in `specs/tech/02-data-model.md` (`app_api`, `app_jobs`, `app_import`);
  nothing to `anon` or `authenticated`.
- Dataset tables: written only by `app_import`; never modified by corrections (ADR-016).

## 4. Tests

- Isolation test (integration, Testcontainers): `app_api` with user A cannot read or change rows of user B.
- Round trip of the new column types through Drizzle and postgres.js when they are new
  (`timestamptz`, `date`, `jsonb`, arrays).
- Apply the migrations on an empty database and on the previous state.

## 5. Finish

- Update `specs/tech/02-data-model.md` (and `specs/glossary.md` for new terms) in the same PR.
- `pnpm check` and the integration tests of `packages/db` pass.
- Migrations run on staging at the next `staging` deployment, then on prod after merge to `main`:
  note any expand/contract follow-up in the PR description.
