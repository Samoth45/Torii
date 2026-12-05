# apps/api — NestJS 12 on Vercel Functions

Skeleton only until T-104 (NestJS app, env validation, error filter, `/health`).

Serverless: no in-memory state, no background process, no WebSocket, 300 s max per request.
Durable data in Postgres (via `packages/db`), cache and rate limits in Redis. Lazy-create clients (cold starts).

## Module styles (ADR-027, specs/tech/06-backend.md §6.3)

- Hexagonal: `sync`, `imports`, `recommendations`, `sources`.
  - `application/ports/` interfaces owned by the use case; `application/commands/` change state
    through ports; `application/queries/` read with direct SQL shaped for the API response.
  - `infrastructure/` adapters (Drizzle, Redis, HTTP). Wire ports in `<module>.providers.ts`
    with injection tokens and `useFactory`; use cases and adapters have no NestJS decorators.
  - Repositories are named by need (`findEntriesForUpdate`), never generic `findAll/save`.
- CQRS queries only, no ports: `catalog` (direct SQL read models).
- Simple layers (controller → service → Drizzle): `accounts`, `cleanup`, `health`.
- Cross-module access only through the other module's `index.ts`.
- The anime dataset import and the anime → TMDB mapping load are not here: they live in `apps/jobs`.

## Requests

- Validate every input with a Zod schema from `packages/shared` (Standard Schema pipe).
- Controllers convert `Result` with `resultToHttp()`; unexpected errors go to the global filter.
- User data queries run inside the `Transaction` port, which sets `app.user_id` for RLS.
- Guards: `ProxySecretGuard` (all), `CsrfGuard` (writes), `SessionGuard` (private routes),
  `CronGuard` (`/internal/*`).
- Rate limit only the routes listed in specs/tech/04-api.md §4.4 (never `GET /sync/pull`).
  The visitor IP comes from `x-client-ip`, trusted only when `x-proxy-secret` is valid.
- MangaDex covers: the API returns the signed relay URL (`/img/md/{sig}/…`, HMAC with
  `IMAGE_PROXY_SECRET`, D-45) only for accepted works; it never returns `uploads.mangadex.org` URLs.

## Tests

- Use cases: unit tests with in-memory fake ports (no containers).
- Drizzle adapters, controllers, auth, sync: integration tests with the Testcontainers helpers
  (T-105). Discord OAuth is simulated.
