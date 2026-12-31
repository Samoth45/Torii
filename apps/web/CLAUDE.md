# apps/web — Next.js 16

Since T-107: `src/proxy.ts`, cover relay route (`src/app/img/md/…/route.ts`, logic in
`src/features/covers/cover-relay.ts`), server env in `src/config/env.ts` (checked at start by
`src/instrumentation.ts`; a new variable goes there and in `.env.example`). Imports without extension
(bundler resolution). Test `proxy.ts` with `next/experimental/testing/server`; stub env with `vi.stubEnv`.

Since T-110: Sentry in `src/instrumentation-client.ts` (browser) and `src/instrumentation.ts` (server),
options and scrubbing in `src/sentry/` (specs 7.6, D-43). Never add tracing, Replay, Feedback, a tunnel
or anything written to browser storage. End-to-end tests: `e2e/*.e2e.ts` (Playwright, `pnpm test:e2e`).

Since T-111: next-intl without i18n routing (D-13). Catalogs `messages/{fr,en}.json` (types from
`fr.json`, `src/global.d.ts`), request config `src/i18n/request.ts` (cookie `locale`, then
Accept-Language, then English), named formats `src/i18n/formats.ts`, action `setLocale` in
`src/i18n/set-locale.ts`. A new key goes in both catalogs: `[NFR-I18N-01]` tests fail otherwise.
ESLint refuses text in JSX and in `alt`, `title`, `placeholder`, `aria-label` (`uiTextRules`).

Since T-112: on pages, `proxy.ts` sets a CSP with a nonce per view (`src/security/content-security-policy.ts`,
D-49). No inline script or `<style>` of your own without that nonce; a new image host goes in
`IMAGE_HOSTS` and specs 7.6. Other security headers: `headers()` of `next.config.ts`.

Since T-203: design system styles in `src/app/globals.css` (imports `@torii/ui/styles/globals.css`,
`@tailwindcss/postcss`). Theme in `src/features/theme/`: `data-theme` on <html> from the `theme` cookie
at server render (dark by default, D-14), action `setTheme`. A `'use server'` file exports async
functions only: constants go in a plain module, otherwise the action fails with a 500 at runtime.

Since T-207: app shell in `src/app/layout.tsx`: `AppTopBar` / `AppBottomTabBar` (client) and `SiteFooter`
(server) from `src/features/navigation/`, routes of the navigation, legal pages and search in
`routes.ts`. The theme toggle sits in the top bar `actions`. In Playwright, never wait for `networkidle`:
link prefetches of pages not built yet answer 404 and stay open in Chromium.

Since T-209: the root layout renders the single `<main>` (full width up to `content-max`, margins
`px-page`, D-52): pages never render another one. Inter from `next/font/google` (self-hosted,
`--font-inter` feeds `--font-sans` in `globals.css`). `QueryProvider` (`src/features/query/`) wraps the app. `pnpm dev` loads the root `.env` through
`next.config.ts` (`src/config/load-root-env.ts`, dev phase only): never `node --env-file*` in the
web scripts, `next dev` forwards it to NODE_OPTIONS where Node refuses it (specs 9).

Since T-309: Server Components read the API through `src/features/catalog/catalog-api.ts` only
(`server-only`, D-53): direct call to `API_ORIGIN` with `x-proxy-secret` (and the Vercel bypass on
staging), never a visitor cookie, header or IP. A route that may 404 or redirect reads its data in
its `layout.tsx`, above `loading.tsx` (real status codes). Work page in `src/app/anime/[id]/`, view and
helpers in `src/features/catalog/`; the country of « Où regarder » only through `useCountry`. E2E
tests read a fake API (`e2e/fake-api/`, fixtures in `e2e/fixtures/`, see its README).

Since T-310: manga page in `src/app/manga/[mangadexId]/` (Server Component only, `getMangaDetails`).
404 and error state shared by the work pages (`work-not-found.tsx`, `work-error.tsx`), name lines
and tags in `work-sections.tsx`. Author links through `authorHref` (`navigation/routes.ts`).

Since T-311: Discover page in `src/app/discover/` (`getTagGroups`, `searchCatalog`), state in the URL
through `src/features/discover/discover-params.ts` (never in React state), view `discover-view.tsx`,
« Voir plus » per block `use-search-more.ts`. Work-page tags link to the search through
`catalog/tag-links.ts`. Network status: `useOnline` (`src/features/network/`).

Since T-312: pages under `/discover` share `DiscoverSection` (title, `SectionNav` links), rendered by each
page's `layout.tsx`. The search lives in the route group `app/discover/(search)/`: never put a `loading.tsx`
directly in `app/discover/`, it would cover the redirects of the other pages. Seasons, rankings and popular views in
`features/discover/`; « Voir plus » of any paged list through `use-more-pages.ts`, cards through
`catalog/catalog-card.tsx`, offline content through `network/offline-gate.tsx`.

Since T-321: studio and author pages (`src/app/studios/`, `src/app/authors/`), shared view
`catalog/creator-works-view.tsx`, order in the URL through `catalog/creator-params.ts`. Studio links through
`studioHref(slug)`; Next.js gives page parameters encoded: read a studio slug with `studioSlugOf`.

## Before any screen

Read the design system rules (`packages/ui/README.md` from T-201, `design/README.md` before),
the screen's mockup in `design/screens/` (see its README: layout, hierarchy and content of the screen,
the nearest one when the screen has none) and the screen's row in `specs/tech/07-frontend.md`
(route, rendering mode, required states). A gap between the mockup and the specs is asked, never guessed.

## Rendering

- Public pages (details, discover, seasons, rankings, legal): Server Components.
- Private pages (list, stats, settings, import): Client Components reading Dexie via
  `useLiveQuery`; never fetch private data from the server for display. Only exception:
  the account identity from `GET /me` (display name in the top bar and settings).
- API calls from the client go through TanStack Query hooks in `src/features/<domain>/`.
- `proxy.ts` (Next.js 16 name for middleware) rewrites `/api/*` to the API with `x-proxy-secret`
  and `x-client-ip` (from `ipAddress()` of `@vercel/functions`, D-26), plus the Vercel protection
  bypass on staging and previews; the browser never calls the API origin directly (server reads: D-53). With `AUTH_ENABLED=false`
  (PR previews), hide every sign-in entry point.

## Structure

- `src/app/` routes only (thin) · `src/features/<domain>/` containers, hooks, Dexie access
- `src/local/` Dexie database and repositories · `src/sync/` sync engine
- Presentational components live in `packages/ui`, not here.

## Every screen

- Handles loading, empty, error and offline states (UI-11), mobile first (360 px).
- All text through next-intl (`messages/fr.json`, `messages/en.json`); error codes via `errors.<CODE>`.
- Forms: react-hook-form + the same Zod schema as the server.
- Images (specs 7.6): native `<img>` (no `next/image` optimization, ADR-018) with
  `loading="lazy"`, `decoding="async"`, `referrerpolicy="no-referrer"` and a neutral fallback.
  Dataset CDNs and TMDB images load directly (CSP `img-src` list in 7.6). MangaDex covers only
  through the relay route `/img/md/{sig}/{mangaId}/{fileName}.{256|512}.jpg` (D-45): it is outside
  the `proxy.ts` matcher, checks the HMAC signature, forwards no visitor header (no IP, `Referer`,
  cookie or `Via`) and turns MangaDex's placeholder into a `502`.
- Writes made by an import or by the guest-to-account migration carry `origin: 'import'` or
  `'migration'`: they never create activity (specs D-25).
