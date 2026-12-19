<p align="center"><img src="design/logo/torii-mark.svg" width="72" alt=""></p>

<h1 align="center">Torii</h1>

<p align="center">Suivi d'anime et de manga, local-first, en français et en anglais, sans publicité.</p>

<p align="center">
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript"></a>
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white" alt="Next.js"></a>
  <a href="https://nestjs.com/"><img src="https://img.shields.io/badge/NestJS-E0234E?logo=nestjs&logoColor=white" alt="NestJS"></a>
  <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL"></a>
  <a href="https://orm.drizzle.team/"><img src="https://img.shields.io/badge/Drizzle-C5F74F?logo=drizzle&logoColor=black" alt="Drizzle"></a>
  <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS"></a>
  <a href="https://vitest.dev/"><img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest"></a>
  <a href="https://pnpm.io/"><img src="https://img.shields.io/badge/pnpm-F69220?logo=pnpm&logoColor=white" alt="pnpm"></a>
  <a href="https://turborepo.com/"><img src="https://img.shields.io/badge/Turborepo-EF4444?logo=turborepo&logoColor=white" alt="Turborepo"></a>
  <a href="https://vercel.com/"><img src="https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white" alt="Vercel"></a>
  <a href="https://code.claude.com/docs/en/overview"><img src="https://img.shields.io/badge/Claude_Code-D97757?logo=claude&logoColor=white" alt="Claude Code"></a>
  <a href="#licence"><img src="https://img.shields.io/badge/licence-MIT-blue" alt="Licence : MIT"></a>
</p>

> **En développement.** Aucune fonctionnalité n'est encore utilisable : le dépôt contient les specs, le design system et le socle technique du monorepo. L'avancement est détaillé [plus bas](#avancement).

## Présentation

Torii est une application web de suivi d'anime et de manga, inspirée d'AniList : il permettra de tenir sa liste (statut, progression, note, dates), de découvrir des œuvres et de savoir où les regarder ou les lire légalement. C'est un projet personnel **non commercial** : pas de publicité ni de service payant. Il sera hébergé sur des offres gratuites.

Il s'adresse aux personnes qui suivent des anime et des manga, francophones et anglophones, en grande partie sur mobile, et aux utilisateurs de MyAnimeList ou d'AniList qui veulent reprendre leur liste. C'est aussi un projet vitrine.

**Périmètre visé du MVP** (détail et critères d'acceptation dans le [cahier des charges](specs/requirements.md)) :

- **Local-first, utilisable sans compte** : la liste vit dans le navigateur (mode invité complet). Un compte, par connexion Discord, la synchronise entre appareils, avec une fusion champ par champ qui garde aussi les modifications faites hors ligne.
- **Français et anglais** : interface bilingue et règles d'affichage des titres selon la langue.
- **Où regarder, par pays** : plateformes légales de streaming, location ou achat pour le pays choisi (données JustWatch via TMDB). Pour le manga, liens officiels de lecture.
- **Recommandations** à partir de sa liste et de ses notes (tags, genres, studios, suites), avec une explication pour chacune, y compris en mode invité, sans rien stocker côté serveur.
- **Import MyAnimeList** (fichier XML, aussi produit depuis AniList par des outils tiers) et **export JSON** complet, réimportable sans perte.
- **Statistiques** (temps passé, volume lu, genres, évolution) à partir d'un journal d'activité.
- Catalogue anime et manga, recherche, saisons et classements, avec un thème sombre par défaut et une interface pensée d'abord pour le mobile.

Sont exclus : la lecture de chapitres et les liens vers des scantrads, les appels à l'API AniList, le contenu pornographique et la publicité.

## Architecture en bref

```mermaid
flowchart LR
  subgraph nav["Navigateur"]
    app["App Next.js"]
    dexie[("Dexie<br/>(IndexedDB)")]
    app <--> dexie
  end
  subgraph vercel["Vercel"]
    web["Next.js 16<br/>proxy.ts, pages publiques"]
    api["API NestJS 12<br/>(Vercel Functions)"]
  end
  pg[("PostgreSQL 17<br/>Supabase")]
  redis[("Redis<br/>Upstash")]
  sources["Sources externes<br/>MangaDex, TMDB, Jikan (Tenrai)"]
  jobs["Jobs GitHub Actions<br/>import hebdomadaire du socle anime"]

  app -- "/api/*" --> web
  web -- "x-proxy-secret" --> api
  api --> pg
  api -- "cache, limites de débit" --> redis
  api -- "proxy + cache" --> sources
  jobs --> pg
```

Le navigateur garde les données privées dans Dexie et les synchronise avec l'API. Il n'appelle jamais l'API directement : le proxy Next.js (`proxy.ts`) relaie `/api/*` en ajoutant un secret partagé. L'API, sans état, s'appuie sur PostgreSQL (Supabase, utilisé comme un Postgres simple) et sur Redis (cache et limitation de débit). Elle interroge les sources externes à la demande, derrière un cache. Le catalogue anime est un jeu de données ouvert, importé chaque semaine par un job GitHub Actions. Détail : [`specs/tech/`](specs/tech/), notamment l'[architecture du back](specs/tech/06-backend.md) et du [front](specs/tech/07-frontend.md).

Monorepo pnpm + Turborepo (cible de la [section 6.1](specs/tech/06-backend.md), les apps et packages n'étant pour l'instant que des squelettes) :

```
.
├── apps/
│   ├── web/          Next.js : front, proxy vers l'API, route relais des couvertures
│   ├── api/          NestJS : API (Vercel Functions)
│   └── jobs/         scripts lancés par GitHub Actions (import du socle anime, contrôle)
├── packages/
│   ├── shared/       schémas Zod, types, codes d'erreur, Result
│   ├── domain/       logique métier pure, partagée par le navigateur et le serveur
│   ├── db/           schéma Drizzle, migrations, clients
│   ├── ui/           composants, Storybook, tokens du design system
│   └── config/       configurations partagées : TypeScript, ESLint, Prettier, Vitest
├── specs/            cahier des charges, specs techniques, ADR, backlog : ils font foi
├── design/           export du design system
├── docs/             comptes rendus des vérifications
├── .devcontainer/    environnement de développement (dev container)
├── .claude/          règles et skills de Claude Code
└── CLAUDE.md         instructions de Claude Code pour tout le dépôt
```

## Méthode : Spec-Driven Development avec Claude Code

Le projet est développé avec [Claude Code](https://code.claude.com/), en partant des specs plutôt que du code. Les documents de [`specs/`](specs/) **font foi** : [cahier des charges](specs/requirements.md) avec des exigences identifiées (`LIST-04`, `SYNC-04`…), [specs techniques](specs/tech/) découpées en un fichier par section, [décisions d'architecture](specs/adr/) (ADR), [décisions D-xx](specs/tech/01-decisions.md) et [glossaire](specs/glossary.md) des termes métier vers les noms du code. Toute évolution passe par une modification de `specs/` dans la même PR.

Le travail est découpé dans le [backlog](specs/backlog.md) en tâches `T-xxx` (et vérifications `V-xx`), chacune avec ses exigences, ses références, ses critères d'acceptation et ses tests attendus. **Une tâche = une branche `task/T-xxx-…` = une PR** vers `staging`, puis `staging` vers `main`. Les vérifications de M0 ont confronté les specs à la réalité des sources et des outils avant d'écrire le code. Leurs comptes rendus sont dans [`docs/verifications/`](docs/verifications/).

**Traçabilité exigence → test** ([ADR-026](specs/adr/ADR-026.md)) : chaque test commence par l'identifiant de l'exigence qu'il vérifie (`it('[SYNC-04] latest score wins')`). Une PR doit ajouter ou modifier au moins un test pour chaque exigence contrôlée de sa tâche. `pnpm traceability` le vérifie dans `pnpm check`, et la CI le vérifiera à partir de T-109 ([section 10](specs/tech/10-traceability.md)). Il produit aussi la matrice exigences × tests.

**Instructions de Claude Code**, chargées seulement quand elles servent : un [`CLAUDE.md`](CLAUDE.md) racine (déroulé d'une tâche, commandes, règles transverses), un `CLAUDE.md` par app ou package, des règles ciblées dans [`.claude/rules/`](.claude/rules/) (tests, migrations, synchronisation, sources, i18n, données personnelles) qui ne se chargent qu'au contact des fichiers concernés, et des skills dans [`.claude/skills/`](.claude/skills/) pour les procédures répétitives (démarrer une tâche, créer un composant, créer une migration).

## Démarrage

Le développement se fait dans un **dev container** ([`.devcontainer/`](.devcontainer/), décision D-46) : Node 26, pnpm, GitHub CLI et Claude Code y sont installés. Cet environnement fait foi : les commandes `pnpm` se lancent dans le conteneur, jamais sur la machine hôte.

**Prérequis** : Docker, [VS Code](https://code.visualstudio.com/) et l'extension [Dev Containers](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-containers).

### Windows (WSL 2)

1. Installer WSL 2 avec une distribution Linux (`wsl --install`, Ubuntu par défaut), puis Docker Desktop avec le moteur WSL 2. Dans Docker Desktop, activer cette distribution : **Settings → Resources → WSL Integration**.
2. Dans WSL, cloner le dépôt **dans le système de fichiers Linux** (par exemple `~/dev/torii`), pas sur un disque Windows (`C:\`, `D:\`) : le dépôt est monté dans le conteneur au même chemin que sur l'hôte, ce dont les tests d'intégration auront besoin (T-105).

   ```sh
   git clone https://github.com/Samoth45/Torii.git ~/dev/torii
   cd ~/dev/torii && code .
   ```

3. Dans VS Code, lancer **« Dev Containers: Reopen in Container »** et choisir la configuration **« Torii »**.

### macOS et Linux

Cloner le dépôt où l'on veut, l'ouvrir dans VS Code, puis **« Dev Containers: Reopen in Container »** et la configuration **« Torii »**. Docker Desktop (macOS) ou Docker Engine (Linux) suffit.

### Dans le conteneur

À la création, le conteneur lance `pnpm install`. Ensuite, une seule fois (les configurations sont gardées dans des volumes Docker et survivent à une reconstruction) :

- Claude Code : lancer `claude` et suivre la connexion.
- GitHub CLI : `gh auth login`.

Commandes disponibles :

| Commande                              | Rôle                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------ |
| `pnpm install`                        | installe les dépendances                                                             |
| `pnpm build`                          | compile les apps et packages                                                         |
| `pnpm dev`                            | lance le front (port 3000) et l'API (port 4000), à partir du `.env` racine           |
| `pnpm lint`                           | ESLint, vérification Prettier et règles de dépendances (dependency-cruiser)          |
| `pnpm typecheck`                      | vérification des types                                                               |
| `pnpm test`                           | tests unitaires (Vitest)                                                             |
| `pnpm check`                          | lint (avec les règles de dépendances), types, tests et traçabilité : avant chaque PR |
| `pnpm test:integration`               | tests d'intégration (Testcontainers, Docker requis)                                  |
| `pnpm requirements`                   | régénère `specs/requirements.json` à partir du cahier des charges                    |
| `pnpm traceability`                   | contrôle de la tâche et matrice exigences × tests (`test-results/traceability.md`)   |
| `pnpm --filter @torii/<nom> <script>` | un seul package                                                                      |

Pas encore disponibles : les tokens (T-201), Storybook (T-202) et la CI (T-109).

**Base et Redis locaux** (T-105) : `docker compose up -d` démarre Postgres 17 (`supabase/postgres`, comme Supabase), Redis et `serverless-redis-http` (émule l'API REST d'Upstash, D-23). Le conteneur de développement utilise le Docker de l'hôte (feature `docker-outside-of-docker`) : après la mise à jour de `.devcontainer/`, reconstruire le conteneur. Depuis le conteneur, les ports publiés se joignent par `host.docker.internal` :

| Service                         | Adresse depuis le conteneur                                        |
| ------------------------------- | ------------------------------------------------------------------ |
| Postgres                        | `postgres://postgres:postgres@host.docker.internal:54322/postgres` |
| Redis (API REST, façon Upstash) | `http://host.docker.internal:8079`, jeton `local-redis-token`      |

`docker compose down` arrête tout, `docker compose down -v` efface aussi les données. Les tests d'intégration (`*.integration.test.ts`, `pnpm test:integration`) démarrent leurs propres conteneurs vides par suite de tests (Testcontainers, `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`, et `TESTCONTAINERS_RYUK_PRIVILEGED=true` pour que Ryuk, qui nettoie les conteneurs, accède au socket Docker d'un hôte où SELinux est actif) : `startTestDatabase()` de `@torii/db/testing` et `startTestRedis()` de `apps/api/test/support/redis.ts`.

**Pare-feu sortant (option)** : désactivé par défaut. La configuration **« Torii (firewall) »** (même image et mêmes volumes, avec `TORII_FIREWALL=on`) ne laisse sortir que les adresses de [`.devcontainer/allowed-domains.txt`](.devcontainer/allowed-domains.txt) et GitHub. Elle sert surtout à lancer Claude Code sans demande de permission. Après une modification de la liste, reconstruire le conteneur (« Dev Containers: Rebuild Container »).

## Avancement

| Jalon | Contenu                        | Tâches              | Statut  |
| ----- | ------------------------------ | ------------------- | ------- |
| M0    | Dépôt et vérifications         | T-100, V-01 → V-10  | terminé |
| M1    | Socle technique                | T-101 → T-113       | terminé |
| M2    | Design system en code          | T-201 → T-209       | terminé |
| M3    | Catalogue                      | T-301 → T-320, V-11 | à venir |
| M4    | Listes et local-first (invité) | T-401 → T-410       | à venir |
| M5    | Comptes et synchronisation     | T-501 → T-512       | à venir |
| M6    | Import / export                | T-601 → T-606       | à venir |
| M7    | Recommandations                | T-701 → T-704       | à venir |
| M8    | Statistiques                   | T-801 → T-802       | à venir |
| M9    | Légal et exploitation          | T-901 → T-906       | à venir |
| M10   | Check-list de lancement public | T-1001 → T-1004     | à venir |

## Sources de données et attributions prévues

Torii n'utilise pas l'API d'AniList. Les sources prévues, toutes derrière des adaptateurs désactivables et un cache ([sources de données](specs/data-sources.md), [cadre légal](specs/legal.md)) :

- **Catalogue anime** : [cedya77/anime-offline-database](https://github.com/cedya77/anime-offline-database), continuation de [manami-project](https://github.com/manami-project/anime-offline-database), sous ODbL 1.0 / DbCL 1.0. Importé chaque semaine et stocké sans modification. Nos corrections sont publiées à part, sous ODbL.
- **Manga** : [MangaDex](https://mangadex.org/) (fiches, couvertures, liens officiels de lecture), crédité, sans lecture de chapitres.
- **Où regarder, synopsis et images** : [TMDB](https://www.themoviedb.org/), avec les disponibilités fournies par [JustWatch](https://www.justwatch.com/). _This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB._
- **Titres localisés, relations, personnages et staff** : MyAnimeList via Tenrai API, une instance du contrat Jikan v4. Torii n'est pas affilié à MyAnimeList.
- **Correspondance anime → TMDB** : [Wikidata](https://www.wikidata.org/) (CC0), puis [Anime-Lists/anime-lists](https://github.com/Anime-Lists/anime-lists), issu de [ScudLee/anime-lists](https://github.com/ScudLee/anime-lists). Anime-Lists est publié **sans licence explicite** : ses correspondances sont importées à l'exécution, jamais incluses dans ce dépôt ni republiées, désactivables, créditées et retirées sur simple demande ([D-41](specs/tech/01-decisions.md), V-03 § 14 et § 15).

La page « Sources et attributions » de l'application reprendra ces mentions (LEG-04).

## Licence

Le code et la documentation sont sous licence **MIT** (voir [`LICENSE`](LICENSE)), avec les exceptions suivantes :

- **Nom et logo** : le nom « Torii » et le logo (fichiers de `design/logo/` et toute reprise du symbole) ne sont pas couverts par la licence MIT. Ils restent la propriété de l'auteur et ne peuvent pas être réutilisés pour un autre projet sans son accord.
- **Données des sources** : le catalogue anime provient de [cedya77/anime-offline-database](https://github.com/cedya77/anime-offline-database) et de manami-project, sous licence ODbL 1.0 / DbCL 1.0. Il n'est pas inclus dans ce dépôt : il est importé à l'exécution. Le fichier de modifications que nous publions (`modifications.jsonl`) est lui aussi sous **ODbL 1.0**.
- **Réponses enregistrées pour les tests** (fixtures de MangaDex, TMDB, Jikan/MyAnimeList) : ces extraits restent la propriété de leurs sources et soumis à leurs conditions d'utilisation. Ils ne servent qu'aux tests automatisés et ne sont pas couverts par la licence MIT.
- **Correspondances anime → TMDB d'Anime-Lists/anime-lists** (issu de ScudLee/anime-lists) : publiées sans licence explicite, elles ne sont couvertes ni par la licence MIT ni par l'ODbL. Elles sont importées à l'exécution, ne sont pas incluses dans ce dépôt et ne sont jamais republiées (ni dans `modifications.jsonl`, ni dans les exports). Elles sont créditées et retirées sur simple demande. Seul un petit extrait, repris par l'intermédiaire de Fribb/anime-lists pour une vérification, figure dans `docs/verifications/V-03-data/`, et il n'est pas non plus couvert par la licence MIT.
