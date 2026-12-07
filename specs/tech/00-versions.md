> Copie de « specs-techniques, section 0.1 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 0. Versions et glossaire

### 0.1 Versions
**Règle** : on prend la **dernière version stable** de chaque outil, **vérifiée sur le registre au moment de l'installation**, jamais de mémoire, épinglée dans le lockfile, puis tenue à jour par Dependabot (ADR-025). Pas de bêta, RC ni canary. Exception : quand un hébergeur impose une version, on prend la sienne partout (dev, CI, recette, prod).
- Vérification : `npm view <paquet> dist-tags` (et pas seulement `version`) : certains projets publient leur dernière ligne stable sous un autre tag que `latest` (cas de **pnpm 12**, publié sous `latest-12` alors que `latest` pointait encore sur la 11 à sa sortie).

Relevé du 04/12/2026 par V-10 (`docs/verifications/V-10.md` : versions, dates, peerDependencies et matrice de compatibilité TypeScript) :

| Outil | Version | Remarque |
|---|---|---|
| Node.js | **26 LTS** (`engines.node: "26.x"`) | LTS depuis le 28/10/2026 ; runtime par défaut des fonctions Vercel |
| Image de développement | `node:26.14.0-trixie@sha256:7cac8c49096be811e6fd4b965ace0998580f863837b09ad882cc236c461ac48a` | dev container (D-46) ; digest d'index multi-arch relevé le 05/12/2026 |
| pnpm | **12.26.x** (`packageManager: "pnpm@12.26.0"`) | réécrit en Rust depuis la 12.0 ; vérifier le tag (`latest-12`). Les scripts d'installation autorisés se déclarent par `allowBuilds` dans `pnpm-workspace.yaml` (`onlyBuiltDependencies` est ignoré : `ERR_PNPM_IGNORED_BUILDS`) |
| Turborepo | **2.11.x** | 2.11.13 au 04/12 |
| TypeScript | **6.0.x** (6.0.3), une seule version pour tout le repo (catalogue pnpm) | décision V-10 : TypeScript 7.0 n'a pas d'API programmatique ; typescript-eslint (« does not support TS 7.0 ») et la CLI NestJS (builders tsc et SWC) refusent de démarrer, dependency-cruiser perd des dépendances. Le montage côte à côte (`@typescript/native` + `@typescript/typescript6`) fonctionne mais n'est pas retenu. Les outils visent **7.1** (en RC au 04/12) : Dependabot ignore `typescript` ≥ 7 ; le passage à la 7.1 stable sera une tâche dédiée qui rejoue la matrice de V-10 |
| PostgreSQL | **17** | la dernière stable est **19** (19/11/2026), mais Supabase crée ses projets en 17 : on s'aligne partout (image `supabase/postgres` 17.x en local et en CI) |
| Next.js | **16.5.x** | Next.js 17 n'est pas sorti ; `middleware.ts` s'appelle désormais `proxy.ts`. `next build` vérifie les types avec le `tsc` du projet |
| React | version requise par Next.js 16 | 19.3.x au 04/12 |
| NestJS | **12.6.x** ; `@nestjs/cli` **12.0.x** | paquets ESM, validation « Standard Schema » native. Builder SWC : `@swc/core` + `@swc/cli` |
| Drizzle ORM / drizzle-kit | **0.45.x** / **0.31.x** | la 1.0 est en RC (changements cassants entre RC) : migration quand elle sera stable |
| postgres (postgres.js) | **4.2.x** | relevé du 30/11/2026 (V-04) : `latest` = 4.2.0, branche 4 sortie le 29/10/2026 ; accepté par drizzle-orm 0.45 (`postgres >=3`). La v4 laisse le serveur décider du type des paramètres : sessions et runtimes en UTC (vérifié : `TimeZone = UTC` sur Supabase, Node en UTC sur Vercel) et colonnes horaires en `timestamptz` (2.1). Options imposées par le pooler : 2.10 |
| Zod | **4.6.x** | — |
| Dexie.js | **4.4.x** | + `dexie-react-hooks` |
| Tailwind CSS | **4.3.x** | — |
| Storybook | **11.0.x** (+ `@storybook/addon-vitest` 11.0.x) | stable depuis le 01/12/2026 (11.0.2 le 03/12) ; vérifié par V-10 avec Vitest 5, l'addon a11y et le docgen par défaut (`react-docgen`) |
| Vitest | **5.1.x** | Node ≥ 22.12 et Vite ≥ 6.4 ; `clearMocks` activé par défaut |
| Vite / `@vitejs/plugin-react` | **8.4.x** / **6.3.x** | le plugin React 6 exige Vite 8 |
| Playwright | **1.65.x** | le Chromium installé en CI doit venir de la même version de Playwright que le lockfile |
| `@sentry/nextjs` | **11.23.x** | relevé du 01/12/2026 (V-05) : `latest` = 11.21.0, puis 11.23.0 au 04/12 (V-10) ; la v11 remplace `sendDefaultPii` par `dataCollection`, dont les défauts collectent tout (configuration : 7.6) |
| typescript-eslint / ESLint | **8.74.x** / **10.16.x** | typescript-eslint : `typescript >=4.8.4 <6.1.0` |
| shadcn (CLI) | **4.24.x** | — |
| `radix-ui` / `sonner` / `cmdk` | **1.8.x** / **2.0.x** / **1.1.x** | primitives de shadcn/ui (T-204). `radix-ui` 1.8.3 est sortie le 06/12/2026 : pnpm la bloque encore (`minimumReleaseAge`), d'où 1.8.2. `cmdk` 1.1.1 date de 2025, c'est la base du Combobox de shadcn/ui |
| next-intl | **4.16.x** | — |
| TanStack Query (`@tanstack/react-query`) | **5.108.x** | — |
| react-hook-form | **7.92.x** | la v8 est en bêta |
| Recharts | **3.11.x** | `react-is` en peer dependency |
| axe-core | **4.14.x** | — |
| Testcontainers | **12.2.x** | Node ≥ 22.22 |
| dependency-cruiser | **18.9.x** | TypeScript pris en charge : `>=2 <7` ou `>=7.1 <8` |
| Sentry SDK de l'API (`@sentry/nestjs`) | **11.23.x** | même version que `@sentry/nextjs` |
| `@upstash/redis` / `@upstash/ratelimit` | **1.41.x** / **2.2.x** | ratelimit : `@upstash/redis ^1.41.1` |
