> Copie de « specs-techniques, section 0.1 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 0. Versions et glossaire

### 0.1 Versions
**Règle** : on prend la **dernière version stable** de chaque outil, **vérifiée sur le registre au moment de l'installation**, jamais de mémoire, épinglée dans le lockfile, puis tenue à jour par Dependabot (ADR-025). Pas de bêta, RC ni canary. Exception : quand un hébergeur impose une version, on prend la sienne partout (dev, CI, recette, prod).
- Vérification : `npm view <paquet> dist-tags` (et pas seulement `version`) : certains projets publient leur dernière ligne stable sous un autre tag que `latest` (cas de **pnpm 12**, publié sous `latest-12` alors que `latest` pointait encore sur la 11 à sa sortie).

Relevé du 28/11/2026 (à revérifier par la tâche V-10) :

| Outil | Version | Remarque |
|---|---|---|
| Node.js | **26 LTS** (`engines.node: "26.x"`) | LTS depuis le 28/10/2026 ; runtime par défaut des fonctions Vercel |
| pnpm | **12.x** | réécrit en Rust depuis la 12.0 ; vérifier le tag (`latest-12`) |
| Turborepo | **2.11.x** | — |
| TypeScript | **7.0.x** | compilateur natif (Go). Pas encore d'API programmatique stable : si un outil du projet (typescript-eslint, CLI NestJS, Storybook) ne la supporte pas, on reste en **6.x** pour tout le repo (tâche V-10). Le guide de migration NestJS 12 installe TypeScript 6 |
| PostgreSQL | **17** | la dernière stable est **19** (19/11/2026), mais Supabase crée ses projets en 17 : on s'aligne partout (image `supabase/postgres` 17.x en local et en CI) |
| Next.js | **16.4.x** | Next.js 17 n'est pas sorti ; `middleware.ts` s'appelle désormais `proxy.ts` |
| React | version requise par Next.js 16 | — |
| NestJS | **12.6.x** | paquets ESM, validation « Standard Schema » native |
| Drizzle ORM / drizzle-kit | **0.45.x** / **0.31.x** | la 1.0 est en RC (changements cassants entre RC) : migration quand elle sera stable |
| postgres (postgres.js) | **4.2.x** | relevé du 30/11/2026 (V-04) : `latest` = 4.2.0, branche 4 sortie le 29/10/2026 ; accepté par drizzle-orm 0.45 (`postgres >=3`). La v4 laisse le serveur décider du type des paramètres : sessions et runtimes en UTC (vérifié : `TimeZone = UTC` sur Supabase, Node en UTC sur Vercel) et colonnes horaires en `timestamptz` (2.1). Options imposées par le pooler : 2.10 |
| Zod | **4.6.x** | — |
| Dexie.js | **4.4.x** | + `dexie-react-hooks` |
| Tailwind CSS | **4.3.x** | — |
| Storybook | **10.6.x** | la 11 est en RC |
| Vitest | **5.1.x** | Node ≥ 22.12 et Vite ≥ 6.4 ; `clearMocks` activé par défaut |
| Playwright | **1.65.x** | — |
| `@sentry/nextjs` | **11.21.x** | relevé du 01/12/2026 (V-05) : `latest` = 11.21.0 ; la v11 remplace `sendDefaultPii` par `dataCollection`, dont les défauts collectent tout (configuration : 7.6) |
| shadcn/ui, next-intl, TanStack Query, react-hook-form, Recharts, axe-core, Testcontainers, dependency-cruiser, Sentry SDK de l'API (`@sentry/nestjs`), `@upstash/redis`, `@upstash/ratelimit` | dernière stable au moment de l'installation | non relevé ici |
