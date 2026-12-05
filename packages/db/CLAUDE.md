# packages/db — Drizzle schema, migrations, clients

Drizzle 0.45 + postgres.js 4 (T-106). Exports: `schema`, `createDbClient({ kind, url })`
(`api` / `jobs` / `import`, options in `connectionOptions`, TLS from the URL host, never an option), `DrizzleTransaction` (adapter of the
`Transaction` port, sets `app.user_id`), `migrateDatabase`. `@torii/db/testing`: `startTestDatabase()`
(migrated by default, `urlFor('app_api')`).

- Scripts: `db:generate` (after a schema change), `db:generate --custom --name <x>` (roles,
  policies, functions by hand), `db:migrate` (`MIGRATION_DATABASE_URL`, read from the root `.env`
  locally), `db:check`, `db:local-roles` (local passwords of the application roles).
- Roles are created without a password; never put a secret in a migration (specs 2.2, 8.4).
- Separate statements of a hand-written migration with `--> statement-breakpoint`.
- drizzle-kit ignores `dbCredentials.ssl` when given a `url`: TLS goes in the URL (`withSslMode`,
  `sslmode=require`). drizzle-kit hides connection errors: to see one, call `migrateDatabase` instead.

- The only place that defines tables (schema `app`) and migrations (`drizzle/`); used by `apps/api` and `apps/jobs`.
- No NestJS, no HTTP, no business rules: schema, client factory, `Transaction` adapter (sets `app.user_id`).
- Pooler options (D-42, specs 2.10): API through the transaction pooler (port 6543) with
  postgres.js `prepare: false`, `max_pipeline: 1`, `max: 5`, `query_timeout`, `ssl: 'require'`;
  migrations and the dataset import through the session pooler (port 5432). Migrations are tracked
  in `drizzle.__drizzle_migrations` (drizzle-kit default), never in `app`.
- Follow `.claude/rules/migrations.md` and the `new-migration` skill for every schema change.
