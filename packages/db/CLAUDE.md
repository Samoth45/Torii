# packages/db — Drizzle schema, migrations, clients

Skeleton only until T-106 (Drizzle, schema `app`, roles, `Transaction` port).

- The only place that defines tables (schema `app`) and migrations (`drizzle/`); used by `apps/api` and `apps/jobs`.
- No NestJS, no HTTP, no business rules: schema, client factory, `Transaction` adapter (sets `app.user_id`).
- Pooler options (D-42, specs 2.10): API through the transaction pooler (port 6543) with
  postgres.js `prepare: false`, `max_pipeline: 1`, `max: 5`, `query_timeout`, `ssl: 'require'`;
  migrations and the dataset import through the session pooler (port 5432). Migrations are tracked
  in `drizzle.__drizzle_migrations` (drizzle-kit default), never in `app`.
- Follow `.claude/rules/migrations.md` and the `new-migration` skill for every schema change.
