# apps/api — NestJS 12 on Vercel Functions

Since T-104: `main.ts` → `parseEnv` (`common/config/env.ts`, refuses to start on a missing variable) →
`createApp` (`app.factory.ts`, global prefix `/api`). `pnpm dev` runs `dist/main.js` on port 4000 with the root `.env`.

- New environment variable: add it to `envSchema` and to `.env.example` in the same PR.
- Inject with `@Inject(TOKEN)` or `@Inject(Class)` on every constructor parameter: Vitest does not
  emit decorator metadata. Tokens: `APP_CONFIG`, `DB`, `JOBS_DB` (`DbClient`), `REDIS`.
- Unexpected errors and source errors: `ErrorReporter` (`common/observability/`, D-48) writes `server_errors`
  (scrubbed) and sends unexpected ones to Sentry. Source adapters call `reporter.sourceError(...)`.
  Unit tests of modules that use the global filter import `TestObservabilityModule`.
- Errors: `common/errors/` (global filter, `ApiError`, `resultToHttp`, validation pipe that gives
  `VALIDATION_FAILED` with `details.paths`). Routes whose body holds list contents use
  `@UseInterceptors(NoBodyLoggingInterceptor)`.
- The Vercel build type-checks `src` again, without `strictNullChecks`: narrow unions with `in`
  (`'error' in result`), not with a boolean field (`result.ok`). It does not resolve `undici-types`
  either, so the fetch `Response` is empty there: type what you read from it locally (`FetchResponse`
  in `sources/infrastructure/http/http-get.ts`). `pnpm typecheck` runs both modes (`tsconfig.vercel.json`).
- HTTP tests start the app with `listen(0)` and call it with `fetch` (no supertest).
- Global guards (`common/security/`, T-107): `ProxySecretGuard` (every route but `/internal/*`) and
  `CronGuard` (`/internal/*`). The visitor IP is `clientIpOf(request)`, undefined without a valid proxy
  secret. Tests calling the app send `x-proxy-secret`. Since T-112, `CsrfGuard`: writes (not GET, HEAD,
  OPTIONS) outside `/internal/*` need `x-requested-with: torii` and `Origin` = `APP_ORIGIN`, so tests
  sending writes add both. Security headers on every response (`security-headers.ts`, `app.setup.ts`).
- Redis (T-113, specs 4.4, 4.5, D-50): `common/rate-limit/` (`@RateLimit(policy)` on sensitive routes only,
  never `GET /sync/pull`; `OUTBOUND_TOKENS` before every source call) and `common/cache/` (`SOURCE_CACHE` and
  `readThrough`). Redis down: requests pass unlimited, cache reads are empty, no outbound token (SRC-06).
  The user of the request: `setCurrentUserId` / `currentUserIdOf` (`common/security/current-user.ts`).
  Tests: `startRateLimitTestApp` (`rate-limit.testing.ts`).
- Sources (T-305): `sources/` exports `MANGA_SOURCE`, `MANGA_LOOKUP`, `ANIME_ENRICHMENT_SOURCE` (Jikan v4 on
  Tenrai, T-307: `enrichment(malId)` answers three parts that fail alone; `SOURCE_JIKAN`, `JIKAN_BASE_URL`) and
  `ANIME_TMDB_LOOKUP` (T-308: anime → TMDB match in `anime_tmdb_links`, search on demand, TMDB synopsis, banner and
  platforms per country; `SOURCE_TMDB`, `TMDB_API_TOKEN`; matches to correct by hand logged as `tmdb_dead_link` and
  `tmdb_movie_at_season_0`) (`index.ts`). Adapters take an
  `HttpGet` transport: `liveHttpGet`, or `fixtureHttpGet(source)` when `SOURCES_MODE=fixtures` (recorded
  files of `test/fixtures/<source>/`, re-recorded locally only with `pnpm --filter @torii/api record-fixtures`).
  Each call checks `SOURCE_PAUSE`, then takes an outbound token. `disabledSource()` gives the "absent" variant of
  a port whose methods answer a `Result` (Jikan: `disabledAnimeEnrichmentSource()`). Unit-test fakes: `sources/sources.testing.ts`.
- Manga routes (T-306): `catalog/` reads manga through `MANGA_LOOKUP`; `manga-works.sql.ts` reads their
  `works` rows and refreshes an existing `manga_snapshots` row (never creates one, T-506 does). A manga's
  `works.id` is `mangaWorkId(mangadexId)` (`@torii/shared`, D-09). `GET /catalog/search` answers two blocks.
- Seasons, rankings, popular (T-312): which anime can be ordered by score is `isRankable`
  (`catalog/queries/anime-ranking.sql.ts`, D-54), never the raw dataset score. Fixed routes (`rankings`) are
  declared before `:id`. MangaDex orders go through `MangaRankingQuery`.
- Studio and producer names (T-321): always shown through `companyDisplayName` (`catalog/queries/company-names.ts`,
  list `catalog/data/company-names.json`: only the names its rule gets wrong). URLs and filters keep the normalized name.
- `GET /api/diagnostics/client-ip` (D-47): staging smoke test only, never registered when `APP_ENV=prod`,
  404 without `x-diagnostics-token`. Smoke tests: `test/smoke/*.smoke.test.ts` (`pnpm test:smoke`).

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
