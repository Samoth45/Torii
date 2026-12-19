# Torii

Anime & manga tracker inspired by AniList, local-first, FR/EN. Portfolio project built with
Spec-Driven Development: every change starts from a backlog task and its requirement IDs.

## How to work on a task

1. Read the task in `specs/backlog.md` (only that task) and the requirements it lists in
   `specs/requirements.md` (search by ID, e.g. `SYNC-04`). Do not read whole spec files.
2. Read only the spec sections, decisions and ADRs named in the task's "Réf." line
   (`specs/tech/NN-*.md`, `D-xx` in `specs/tech/01-decisions.md`, `specs/adr/ADR-NNN.md`).
   A task that builds or changes a screen also reads its mockup in `design/screens/`.
3. If the task, the specs and the code disagree, stop and ask. Never guess a business rule.
4. Work on a branch named `task/T-xxx-<slug>` (or `task/V-xx-<slug>`), opened as a PR to `staging`.
   A fix of a task already merged goes on `fix/T-xxx-<slug>` (no task check, specs 10);
   `staging` is merged to `main` by PR. CI reads the task from the branch name.
5. Write tests first for each requirement ID, then the code. One task = one branch = one PR.
6. Before finishing: `pnpm check` must pass, including the task traceability check (T-108).
   Report any spec gap in the PR description and update `specs/` in the same PR.

Use the `start-task` skill for the full checklist.

## Commands

- Dev environment: VS Code "Dev Containers: Reopen in Container" (`.devcontainer/`, specs D-46).
  Every `pnpm` command runs inside the container. If `DEVCONTAINER` is not `true`, stop and ask:
  never run pnpm on the host.
- `pnpm install` / `pnpm build` / `pnpm lint` (ESLint + Prettier check + dependency rules) / `pnpm typecheck` / `pnpm test`
- `pnpm format` — format with Prettier
- `pnpm check` — lint (with dependency rules) + typecheck + unit tests + task traceability (run before every PR).
- `pnpm requirements` — regenerate `specs/requirements.json` after any change to `specs/requirements.md`.
- `pnpm traceability` — reads `test-results/*.json` of each package: tag check, global matrix
  (`test-results/traceability.md`) and task check on `task/T-xxx-…`. If a controlled ID is only
  tested by an integration test, run `pnpm test:integration` first.
- `pnpm deps:check` — dependency rules only (dependency-cruiser, `packages/config/dependency-cruiser.js`).
- Single package: `pnpm --filter @torii/<name> <script>` (e.g. `pnpm --filter @torii/domain test`)
- `docker compose up -d` — local Postgres 17, Redis and serverless-redis-http (reach them at `host.docker.internal`)
- `pnpm test:e2e` — Playwright end-to-end tests of `apps/web` (`e2e/*.e2e.ts`, since T-110, pages read a fake API since T-309): builds the app
  with a fake EU Sentry DSN, needs Chromium (`pnpm --filter @torii/web exec playwright install chromium`).
- `pnpm test:integration` — integration tests (`*.integration.test.ts`, Testcontainers, needs Docker; not in `pnpm check`).
  Helpers: `startTestDatabase()` (`@torii/db/testing`), `startTestRedis()` (`apps/api/test/support/redis.ts`)
- Added by later tasks (do not assume they exist before): `pnpm dev` (api 4000 since T-104, web 3000 since T-107) · `pnpm --filter @torii/db db:*` Drizzle
  migrations (T-106, see `packages/db/CLAUDE.md`) · `pnpm tokens` (T-201) ·
  `pnpm storybook` (port 6006) / `pnpm test-storybook` (stories + axe in Chromium, not in `pnpm check`;
  run it before `pnpm traceability` when stories changed) / `pnpm build-storybook` (T-202).
- CI/CD (T-109): `.github/workflows/` (`checks.yml` shared by `ci.yml`, `deploy-staging.yml`, `deploy.yml`).
  `pnpm ci:fixtures-mode` fails unless `SOURCES_MODE=fixtures`. `pnpm --filter @torii/api test:smoke`
  runs only in `deploy-staging.yml`. Manual cloud settings: `docs/operations/environments.md`.

## Repo map

- `apps/web` Next.js 16 front · `apps/api` NestJS 12 API · `apps/jobs` GitHub Actions scripts (dataset import)
- `packages/shared` Zod schemas, types, error codes, `Result`
- `packages/domain` pure business logic shared by browser and server
- `packages/db` Drizzle schema, migrations, clients, `Transaction` adapter (no NestJS)
- `packages/ui` components, Storybook, design tokens
- `packages/config` shared TypeScript, ESLint, Prettier and Vitest configs
- `specs/` requirements, glossary, technical specs (one file per section), ADRs (ADR-001 … ADR-029),
  backlog, design and legal docs — the source of truth
- `design/` design system export (README, tokens, components) and screen mockups (`design/screens/`)
- `.devcontainer/` the dev container (D-46) · `.claude/` rules and skills for Claude Code

Each app/package has its own CLAUDE.md, loaded when you work there.

## Rules that always apply

- **Language** (ADR-028): all identifiers in English (tables, columns, enum values, endpoints,
  URLs, error codes, types, files, translation keys, test names). Business terms follow
  `specs/glossary.md`; add new terms there. Specs and UI copy stay French/English as written.
- French prose (docs, README, PR descriptions, UI copy): no semicolons; use short sentences or commas instead.
- **Traceability** (ADR-026, specs 10): every test name starts with the ID(s) of what it verifies.
  A test of a requirement carries the requirement ID, e.g. `it('[SYNC-04] latest score wins')`.
  A test of a technical decision carries the decision ID instead, `[D-xx]` or `[ADR-xxx]`
  (e.g. `[ADR-027] transaction port rolls back on exception`): never tag a test with a requirement
  it does not verify. Traceability counts requirement IDs only and ignores `D-xx` / `ADR-xxx` tags.
  For every controlled ID of the task (plain ID or `ID (CAn)`, not `(prép.)` / `(revue)`), the PR
  must add or modify at least one test that really verifies that requirement.
- **Layers** (ADR-027): `packages/domain` imports only `packages/shared`; `application/` code
  never imports NestJS, Drizzle, Redis or HTTP clients; `apps/jobs` never imports `apps/api`.
  `pnpm check` enforces it with dependency-cruiser (T-102); never weaken a rule to make it pass.
- **Errors**: expected failures return `Result`; only unexpected ones throw. The server never
  sends human-readable messages, only stable error codes from `packages/shared/src/errors.ts`.
- **UI**: no hard-coded user-facing text; every new component ships with stories for all states.
- **Versions** (specs 0.1): use the latest stable release, checked with `npm view <pkg> dist-tags`
  at install time, never from memory, and pinned exactly. No beta, RC or canary. Exceptions:
  Postgres stays on 17 (Supabase); TypeScript stays on 6.0.x, one version for the repo through the
  pnpm catalog (`catalog:`), until the tools support 7.1 (V-10). pnpm 12: packages allowed to run
  install scripts are listed in `allowBuilds` (`pnpm-workspace.yaml`).
- **Staging and production databases**: Never run a command that writes to the staging or
  production database (migrations, scripts, SQL) without the user's explicit approval for that
  command. Diagnose with read-only queries first.
- **Secrets**: never in code, fixtures or logs. Use `.env.example` for new variables and add them
  to the env schema (`apps/*/src/**/config`).

## Never

- Call real external sources (MangaDex, Jikan/Tenrai, TMDB, Wikidata, Anime-Lists, Discord) in
  tests or CI: use recorded fixtures (`SOURCES_MODE=fixtures`).
- Call the AniList API, or add chapter reading, scanlation links or scanlation groups.
- Request or store pornographic content; MangaDex `contentRating` is always explicit.
- Log, cache or send to Sentry personal data, list contents or request bodies of sync,
  imports or recommendations.
- Use Supabase Auth, PostgREST, Realtime or Storage; the database is plain Postgres.
- Edit generated files (`tokens.css`, `requirements.json`, Drizzle snapshots, `pnpm-lock.yaml`) by hand.
- Add a dependency without checking it is maintained and its licence is compatible.
- Commit, push or open a PR unless asked.
