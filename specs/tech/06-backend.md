> Copie de « specs-techniques, section 6 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 6. Code back : monorepo et modules NestJS

### 6.1 Monorepo (pnpm + Turborepo)
```
.
├── apps/
│   ├── web/              Next.js — front
│   ├── api/              NestJS — API (Vercel Functions)
│   └── jobs/             scripts Node lancés par GitHub Actions, un dossier par job sous `src/` :
│                         `src/dataset-import/` (application + infrastructure propres, D-30), `src/job-check/`.
│                         Les sauvegardes vivent dans le dépôt privé `backups`, pas ici
├── packages/
│   ├── shared/           schémas Zod, types, codes d'erreur, Result, format d'export (+ JSON Schema)
│   ├── domain/           logique pure : merge, deletion, validation, activity, recommendation scoring, export conversions
│   ├── db/               schéma Drizzle, migrations, fabrique de clients, adapter Transaction (sans NestJS) — D-30
│   ├── ui/               composants (primitives shadcn + composants métier) + Storybook + tokens
│   └── config/           tsconfig, ESLint, Prettier, dependency-cruiser, Vitest partagés
├── .devcontainer/        dev container : Dockerfile, devcontainer.json, pare-feu — l'environnement qui fait foi (D-46)
├── .claude/              règles (rules/) et skills de Claude Code (T-101)
├── design/               export du design system (README, tokens.json, composants) — D-32
├── specs/                D-32 : le repo fait foi après T-100 (correspondance en fin de section 1)
│   ├── requirements.md         cahier des charges (copie ; source des identifiants d'exigences)
│   ├── glossary.md             glossaire FR → code (section 0.2)
│   ├── tech/                   ce document, une section par fichier (00-versions.md … 11-adr-deviations.md)
│   ├── adr/                    un fichier par ADR (ADR-001.md … ADR-029.md)
│   ├── backlog.md
│   ├── design.md, legal.md, scope.md, data-sources.md
│   ├── requirements.json       généré (`pnpm requirements`)
│   └── review-requirements.json   exigences vérifiées en revue (10)
├── tools/traceability/   croise requirements.json, la tâche en cours et les rapports de tests → matrice + échecs (D-31)
├── docs/
│   ├── processing-register.md  registre des traitements (NFR-RGPD-05)
│   └── verifications/          notes V-xx (créé par T-100)
├── .github/workflows/    ci.yml, deploy-staging.yml, deploy.yml, dataset-import.yml, job-check.yml (backup.yml : dépôt privé `backups`)
├── docker-compose.yml    Postgres 17 (supabase/postgres) + Redis + serverless-redis-http
├── CLAUDE.md
└── turbo.json, pnpm-workspace.yaml
```

### 6.2 Règles de dépendances (dependency-cruiser, NFR-MAINT-04)
Abréviations de la colonne « Interdit » :
- **Redis** : `@upstash/*`, `ioredis`, `redis`
- **clients HTTP** : `undici`, `axios`, `got`, `ky`, `node-fetch`, `node:http`, `node:https`. La liste s'allonge si un autre client entre dans le dépôt
- **modules Node** : tout module intégré de Node (`node:fs`, `fs`…).

Les imports de type seuls (`import type`) comptent comme des imports. Les fichiers `*.test.ts(x)` suivent les mêmes règles, avec `vitest` autorisé en plus.

| Depuis | Peut importer | Interdit |
|---|---|---|
| `packages/shared` | ses propres fichiers, `zod` (liste blanche) | tout le reste, modules Node compris (le package tourne aussi dans le navigateur) |
| `packages/domain` | ses propres fichiers, `packages/shared` (liste blanche) | tout le reste : NestJS, Drizzle, `packages/db`, Redis, clients HTTP, Dexie, React, `zod` en direct, modules Node |
| `packages/db` | `packages/shared`, `drizzle-orm`, driver Postgres | `@nestjs/*`, `apps/*` |
| `apps/api/src/*/application/**` | `packages/domain`, `packages/shared`, ports du même module | `@nestjs/*`, `drizzle-orm`, `packages/db`, Redis, clients HTTP, `infrastructure/**` |
| `apps/api/src/*/infrastructure/**` | `application/ports` du même module, `packages/*`, bibliothèques d'infra | `application/commands|queries` d'un **autre** module |
| un module `apps/api/src/<a>/` | `common/`, `index.ts` public d'un autre module | fichiers internes d'un autre module |
| `apps/jobs` | `packages/db`, `packages/domain`, `packages/shared`, ses propres fichiers | `apps/*` (dossiers ou `@torii/api`, `@torii/web`), `@nestjs/*` |
| `apps/jobs/src/*/application/**` | `packages/domain`, `packages/shared`, ports du même job | `drizzle-orm`, `packages/db`, clients HTTP, `infrastructure/**` |
| `packages/ui` | `packages/shared` | Dexie, `apps/*` |
| `apps/web` | `packages/shared`, `packages/domain`, `packages/ui` | autres `apps/*`, `packages/db` |

**Appels globaux interdits (ESLint)** : dependency-cruiser ne voit que les imports. Dans `packages/domain/src/**`, `apps/api/src/*/application/**` et `apps/jobs/src/*/application/**`, hors tests, ESLint interdit `fetch` (et `globalThis.fetch`), `process`, `Date.now()`, `new Date()` sans argument, `Date()` et `Math.random()`. Ce code reçoit l'heure, l'aléa, le réseau et la configuration par un port (`Clock`, source, config). `new Date(valeur)` reste permis.

**Mise en œuvre (T-102)** : règles dans `packages/config/dependency-cruiser.js` (`pnpm deps:check`, lancé par `pnpm lint`) et `pureCodeRules` dans `packages/config/eslint.js`. Chaque règle dependency-cruiser a un fichier de violation dans `packages/config/dependency-cruiser/fixtures/` (même arborescence que le dépôt, hors build, lint et typecheck), vérifié par `src/dependency-cruiser.test.ts`. La règle ESLint est vérifiée par `src/eslint.test.ts`.

### 6.3 Modules de l'API
```
apps/api/src/
├── main.ts / app.module.ts
├── common/
│   ├── config/          validation Zod des variables d'environnement au démarrage
│   ├── db/              fournit les clients de packages/db (db, jobsDb) et l'adapter Transaction aux modules
│   ├── cache/           client Upstash, SourceCache (frais / servable), verrous
│   ├── rate-limit/      guard entrant (IP via x-client-ip, D-26), OutboundTokens (port + adapter Redis)
│   ├── security/        ProxySecretGuard, CronGuard, CsrfGuard, SessionGuard (+ @CurrentUser())
│   ├── errors/          filtre global, resultToHttp(), intercepteur NoBodyLogging
│   └── observability/   Sentry (nettoyage des données personnelles), journal server_errors (ErrorReporter, D-48)
├── sync/                ── hexagonal ──
│   ├── application/
│   │   ├── ports/       ListEntryRepository, PreferencesRepository, ActivityRepository, DeviceRepository,
│   │   │                CatalogReader, MangaReferencer, Clock, Transaction
│   │   ├── commands/    apply-batch.command.ts
│   │   └── queries/     pull.query.ts (port PullReader)
│   ├── infrastructure/  list-entry.drizzle.ts, pull.sql.ts, system-clock.ts, …
│   ├── sync.controller.ts, sync.module.ts, sync.providers.ts
├── imports/             ── hexagonal ── resolve-batch.command.ts ; ports MappingRepository, MangaSource
├── recommendations/     ── hexagonal ── compute-recommendations.query.ts ; ports AnimeCandidates, MangaCandidates, UserList, RecommendationCache
├── sources/             ── hexagonal ── ports MangaSource, AnimeEnrichmentSource (Jikan), AvailabilitySource (TMDB) ;
│                         adapters HTTP + « fixtures » (CI) + « disabled » ; script `record-fixtures` (T-305)
├── catalog/             ── CQRS, sans ports ── queries SQL directes (search, details, seasons, rankings, popular, studios, authors, summaries) ;
│                         manga lus par `MANGA_LOOKUP` (module sources), la fiche manga rafraîchit le snapshot existant (`manga-works.sql.ts`, T-306)
├── accounts/            ── couches ── auth.controller, me.controller, sessions.service, discord.strategy, export.service
├── cleanup/             ── couches ── cleanup.controller (/internal/cleanup), cleanup.service
└── health/              ── couches ──
```
- **Repositories = ports** aux méthodes nommées selon le besoin (ex. `findEntriesForUpdate(userId, workIds)`, `findProcessedOperations(deviceId, numbers)`) ; **pas** de repository générique.
- **Injection** : les cas d'usage n'ont aucun décorateur NestJS ; `*.providers.ts` les relie aux adapters par `useFactory` (`{ provide: LIST_ENTRY_REPOSITORY, useFactory: (db) => new ListEntryDrizzleRepository(db), inject: [DB] }`), ce qui évite aussi les décorateurs sur les adapters.
- **`Result`** (D-11) :
  ```ts
  export type Result<T, E extends ErrorCode = ErrorCode> =
    | { ok: true; value: T } | { ok: false; error: E; details?: Record<string, unknown> };
  export const ok = <T>(value: T) => ({ ok: true, value }) as const;
  export const err = <E extends ErrorCode>(error: E, details?: Record<string, unknown>) => ({ ok: false, error, details }) as const;
  ```
  Les controllers appellent `resultToHttp(r)` (table 4.2) ; les exceptions ne servent qu'à l'inattendu.
- **Feature flags** : `SOURCE_JIKAN=enabled|disabled`, `SOURCES_MODE=live|fixtures` (SRC-04).
- **Jikan** : l'API publique `api.jikan.moe` est **arrêtée depuis le 01/10/2026** (V-02, E-13). « Jikan » désigne ici le **contrat d'API Jikan v4** ; l'adaptateur vise une instance dont l'adresse est configurable (`JIKAN_BASE_URL`). Les noms `JIKAN_BASE_URL`, `SOURCE_JIKAN` et `AnimeEnrichmentSource` désignent le contrat, pas l'instance : changer d'instance ne change que la valeur. Une instance absente ou en panne déclenche le repli d'ADR-014 (R-10).
  - **Instance** : **Tenrai API** (ADR-029, V-08). Limites, pause sur 429 et délai d'attente : 4.4.
  - **Lecture** : titres dans `titles[]` (types `English`, `French`), synopsis, relations dans `/full` (`relations[].entry[]` : `mal_id`, `type`, `name`), personnages (`character`, `role`), staff (`person` + `positions[]`), `rating`. Pas d'appel à `/relations`.
  - L'adaptateur **ignore les champs inconnus** (Tenrai en ajoute : `moreinfo`, `favorites`, `images` et `media_type` des relations) et retire la mention `[Written by MAL Rewrite]` du synopsis (le crédit reste porté par la source, LEG-04).
  - **Erreurs** : enveloppe `{status, type, message, error, path}` ; 404 `ResourceNotFoundException` = introuvable (blocs `null`).
- **MangaDex** : `contentRating[]` toujours explicite (`safe`, `suggestive`, + `erotica` si PREF-02), car le défaut de l'API inclut `erotica`. L'adaptateur **rejette toute réponse dont `attributes.contentRating` vaut `pornographic`** (traitée comme introuvable), et toute réponse `erotica` quand PREF-02 est inactif. C'est indispensable pour `GET /manga/{id}`, qui ne filtre pas (D-40, V-02 § 5).
  - **Requêtes** (V-07) : `includes[]=cover_art` pour lire `fileName`, listes comprises, plus `author` et `artist` pour les œuvres d'une personne (`authorOrArtist`, CAT-05) ; filtres de la recherche (`year`, `status[]`, `publicationDemographic[]`, `includedTags[]` et `excludedTags[]` avec leurs modes explicites, 4.3) ; liste des tags par `GET /manga/tag` (cache 4.5) ; classements `order[rating]=desc` (DISC-05) et `order[followedCount]=desc` (DISC-06) ; recherche par titre avec `order[relevance]=desc` (le défaut est le dernier chapitre publié) ; `offset + limit ≤ 10 000` et `limit ≤ 100`. Accès groupés, pour éviter les « abusive patterns » : `ids[]` (100 au plus) et `GET /statistics/manga?manga[]=…` (100 identifiants testés).
  - **Note MangaDex** = `statistics.rating.bayesian`, arrondie à 2 décimales : elle n'est pas dans `GET /manga`, et c'est elle qui détermine l'ordre du tri.
  - **Liens officiels** (DISPO-03) : `engtl`, `raw`, `amz`, `ebj`, `cdj`, `bw` (préfixé par `https://bookwalker.jp/`) et les valeurs d'`officialLinks` ; URL `https` seulement, domaines `mangadex.org` exclus ; autres clés ignorées, dont `bl` (non documentée). `links` peut valoir `{}` ou `null`.
  - **Erreurs** : un 400 peut avoir un corps en texte brut (`limit` > 100) ; un 429 ou un 403 met la source en pause (4.4).
  - **Nombre de chapitres** (T-306) : `lastChapter` des attributs de l'œuvre, seulement si le statut est `completed` et la valeur un entier positif. Sinon inconnu (CAT-02 CA2, LIST-03 CA2). Les endpoints de chapitres ne sont jamais appelés.
  - **Couverture** : l'adaptateur rend `cover_file` ; l'API construit l'URL relais signée (`/img/md/{sig}/{mangaId}/{fileName}.{256|512}.jpg`, HMAC avec `IMAGE_PROXY_SECRET`, D-45) pour les seules œuvres acceptées.
- **Démarrage à froid** : rien de lourd au démarrage ; clients Drizzle et Redis créés paresseusement.

### 6.4 Recommandations : algorithme (D-10, ADR-019)
- **Poids d'une œuvre de la liste** :
  - notée : `w = (score − userMean) / max(1, userStdDev)`, borné à [−2, 2] ;
  - non notée : `completed` 0,5 · `repeating` 0,6 · `current` 0,4 · `planning` 0,2 · `paused` 0,1 · `dropped` −1 ;
  - abandonnée et notée : `min(w, −0,5)` ;
  - moins de 3 notes : moyenne 7, écart type 1,5.
- **Profil** : `profile[t] = Σ w × idf(t)` sur les tags (adultes exclus) et studios (× 0,5). Anime : `idf(t) = ln(N / (1 + work_count(t)))`, `N` lu dans `tag_corpus` ; manga : `idf(t) = 1` au MVP (D-35). Pour un manga d'invité inconnu du serveur, les tags viennent de la requête (4.3).
- **Score d'un candidat** : cosinus profil / vecteur du candidat ; départage par la note agrégée normalisée (× 0,05).
- **Candidats** : anime → 2 000 œuvres actives les mieux notées partageant un des 10 tags les plus forts ; manga → `manga_snapshots` + 1 à 2 recherches MangaDex sur les 3 tags les plus forts (cache 24 h).
- **Suites** (`sequels`, affichées en premier) : relations des œuvres `completed`/`current`/`repeating` de poids ≥ 0, absentes de la liste. Le type de relation n'est connu que s'il est dans le cache Jikan : suite ou préquelle typée → raison « suite de X » / « préquelle de X » ; type inconnu → raison **« œuvre liée à X »**, et l'œuvre passe après les suites typées.
- **Explication** : 3 tags les plus contributifs + œuvre de la liste la plus similaire ; pour une relation, le type s'il est connu.
- **Volumes** : 24 `forYou` + 12 `sequels` ; cache compte 1 h (`{prefix}:recs:{userId}:{syncVersion}`, avec `users.sync_version`). Un push qui modifie la liste change la version, donc la clé : l'invalidation ne coûte aucune commande Redis (D-44).
- **Tests** : profils types (fan de mecha, liste vide, tout noté 8, uniquement des abandons, invité avec des manga inconnus du serveur).

### 6.5 Import du socle (`apps/jobs/dataset-import`, ADR-013, D-29)
1. `job_runs` démarré ; tables de travail vidées.
2. **Chargement** :
   - **release** : téléchargement en flux de `https://github.com/cedya77/anime-offline-database/releases/download/latest/anime-offline-database.jsonl`. Le tag `latest` existe et ses assets sont remplacés chaque semaine. Le SHA-256 du fichier est vérifié par rapport au `digest` de l'asset (API GitHub `releases/tags/latest`). Le nom de la release (`AAAA-SS`) se lit dans l'URL `$schema` de la **ligne de métadonnées** (ligne 1, `…/refs/tags/2026-47/…`), qui donne aussi `lastUpdate`. Cette ligne n'est pas une entrée. Si la release, **la version de la liste adulte et celle de la liste des libellés de tags** (T-313) sont celles du dernier import réussi, le job n'écrit rien dans le socle (`job_runs` : `succeeded`, `counters.skipped = true`) et passe directement à l'étape 6. Si seules les listes ont changé, le job recharge les deux listes dans une seule transaction, sans rien charger du socle (`counters.lists_only = true`) : la liste adulte déclenche le classement de l'étape 4 (D-39) quand sa version a changé (`counters.adult_list_only = true`, nom gardé pour l'historique de `job_runs`). La version comparée est celle notée par le dernier import réussi (`counters.adult_list_version`) : un import antérieur à T-303 n'en a pas, le premier passage qui suit reclasse donc tout le socle. Certaines semaines n'ont aucun asset (V-01) : un fichier absent (JSONL ou dead entries) fait échouer l'import avec `DATASET_ASSET_MISSING`. Une semaine sans asset ne déclenche donc pas d'alerte, deux de suite oui (`job-check`, 8 jours). La liste est lue et validée avant la release : une liste illisible ou mal formée (tag ou œuvre en double, classement inconnu) fait échouer l'import avec `DATASET_ADULT_LIST_INVALID`. La liste des libellés de tags (`tag-labels.json`, 2.4) est lue et validée de même : tag en double, tag sans `group` ni `hidden`, groupe inexistant ou utilisé par aucun tag, clé de groupe en double, catégorie inconnue ou libellé vide font échouer l'import avec `DATASET_TAG_LABELS_INVALID` ;
   - **lignes** → `anime_dataset_load_entries` par lots de 1 000 (`COPY` ou insertions groupées), avec `fingerprint = sha256(ligne sans le champ score)` (D-38). La ligne est relue en JSON, privée de `score` et sérialisée de façon stable, avec un ordre de clés fixe. Les `source_ids` sont calculés par la table de motifs de 2.4 ; les URL non reconnues sont comptées (`job_runs.counters.unmatched_urls`) et l'import échoue quand elles dépassent **0,1 %** des URL de `sources` et `relatedAnime` (T-302 : V-01 n'en compte aucune, un fournisseur qui change de domaine en ferait 2 à 5 %). Les domaines de `picture` et `thumbnail` absents de la CSP (7.6) sont comptés de la même façon (`counters.unknown_image_hosts`), sans faire échouer l'import ;
   - **dead entries** : les 5 fichiers `<fournisseur>-minified.json` → `anime_dataset_load_dead` (`source` déduite du nom du fichier, 2.4).
   - **Codes d'échec** notés dans `job_runs.error` (T-302) : `DATASET_ASSET_MISSING`, `DATASET_SOURCE_UNAVAILABLE`, `DATASET_DIGEST_MISMATCH`, `DATASET_METADATA_INVALID`, `DATASET_UNMATCHED_URLS`, `DATASET_ADULT_LIST_INVALID` (T-303), et `DATASET_IMPORT_FAILED` pour une erreur imprévue. Les tables de travail sont vidées après un échec.
   - **Compteurs du chargement** : `release`, `last_update`, `skipped`, `lines` (entrées), `urls`, `unmatched_urls`, `unknown_image_hosts` (domaines distincts) et `unknown_image_host_names` (20 au plus), `dead_entries`.
   Aucune table du socle n'est touchée pendant cette étape.
3. **Différences** (SQL) : chaque ligne chargée est rattachée à une œuvre existante par **égalité d'au moins une de ses paires `source_ids`** avec un identifiant `external_ids` d'origine `dataset` (index GIN de la table de travail). Cas particuliers :
   - **une ligne correspond à plusieurs œuvres** (le socle a fusionné deux entrées) : l'œuvre la plus ancienne (`created_at`) reçoit la ligne ; les autres passent en `merged` avec `merged_into` = cette œuvre ;
   - **plusieurs lignes correspondent à une même œuvre** (le socle a scindé une entrée) : l'œuvre suit la ligne qui **partage un identifiant MAL** avec elle (`mal_ids`, une ligne peut en avoir plusieurs), sinon celle qui partage le plus de `source_ids`. Les autres lignes deviennent de nouvelles œuvres ;
   - on obtient ensuite les ensembles **nouvelles**, **modifiées** (empreinte différente), **inchangées**, et **disparues** (œuvres du socle sans ligne correspondante) ;
   - une œuvre disparue est **fusionnée** (`merged`) si l'un de ses identifiants apparaît dans les `source_ids` d'une ligne vivante, avec `merged_into` = l'œuvre de cette ligne. Sinon elle est **retirée** (`retired`). Les dead entries **confirment** un retrait sans le détecter : un identifiant mort n'apparaît plus dans aucune ligne vivante (V-01).
   - **Mise en œuvre** (T-302) : tables temporaires de la transaction, `import_lines (line_no, work_id, kind)` (`new`, avec un identifiant tiré dès ce calcul, `changed`, `unchanged`) et `import_gone (work_id, merged_into)`. Seules les œuvres `active` et `excluded` peuvent disparaître. Une œuvre `retired` dont un identifiant revient dans une ligne est **réactivée** (T-302) : elle reprend la ligne, repasse en `active` et son entrée est réécrite comme une modifiée (compteur `reactivated`). Le classement adulte la remet en `excluded` si besoin. Une œuvre disparue est fusionnée dans l'œuvre de la ligne avec laquelle elle partage le plus d'identifiants. Le compteur `retired_confirmed_dead` donne les retraits confirmés par une dead entry. `app_import` rafraîchit les statistiques des tables de travail (`analyze`, droit `MAINTAIN`) avant ce calcul.
4. **Application en une seule transaction** :
   - fusionnées → **transfert** de leurs identifiants `dataset` vers l'œuvre cible (`update external_ids set work_id = merged_into`), **avant** l'insertion des identifiants des lignes. Sans ce transfert, la contrainte `unique (media_type, source, value)` bloque l'insertion (V-01 : 38 à 97 conflits par import réel). Le lien avec l'ancienne œuvre reste porté par `works.merged_into` ;
   - nouvelles → `works` + `anime_dataset_entries` (listes comprises) + `anime_dataset_scores` si la ligne a un score + `external_ids` (`dataset`) ;
   - modifiées (empreinte hors score différente) → remplacement de `anime_dataset_entries`, de son score et des identifiants `dataset` ;
   - inchangées → **aucune écriture dans `anime_dataset_entries`** (SRC-01 CA3). Seul leur **score** est mis à jour sur place, et seulement si sa valeur arrondie a changé : environ 9 000 par semaine, contre environ 1 100 à 1 600 entrées modifiées (V-01). Un score disparu supprime la ligne de `anime_dataset_scores` ;
   - disparues → `state = 'retired'` ou `merged` selon la règle de l'étape 3 ;
   - **libellés des tags** (T-313) : la liste `tag-labels.json` est chargée dans `tag_classifications` (`group_key`, `hidden`, `category`, `label_fr`, `label_en`), en n'écrivant que les lignes qui changent. Un tag sorti de la liste revient à `other`, sans groupe, sans libellé et non masqué. La colonne `adult` n'est pas touchée ;
   - **classement du contenu de toutes les œuvres du socle** (`active` et `excluded`, pas seulement les nouvelles et modifiées), **dans les deux sens** (D-39). La liste versionnée est d'abord chargée dans `tag_classifications` et `adult_overrides`. Ensuite, par priorité : correction manuelle (`catalog_corrections`, `field = 'adult'`, source `manual`), puis correction de la liste (`adult_overrides`, source `mal`), puis tags (`pornographic` → `state = 'excluded'` ; `erotica` → `content_rating = 'erotica'`, source `tag`). Une œuvre qui n'est plus classée revient à `active` / `safe` (source `null`). Une seule requête `update … from`, par jointures, qui **n'écrit que les lignes dont `(state, content_rating, content_rating_source)` change** (`is distinct from`). Mesuré sur `2026-47` (V-02 § 9) : environ 0,2 s et aucune écriture une semaine ordinaire ; 134 lignes pour un changement de liste ; sans ce filtre, 38 519 lignes et 14 Mo de WAL à chaque import ;
   - **Mise en œuvre** (T-303, `apps/jobs`, `adult-classification.ts`) : la liste n'écrit dans `tag_classifications` et `adult_overrides` que les lignes qui changent. Un tag encore absent de `tag_classifications` y entre avec la catégorie `other`. Une correction de la liste se rattache par `external_ids` limité à `media_type = 'anime'` (les identifiants MAL anime et manga se chevauchent). Si deux corrections de la liste atteignent la même œuvre (une entrée à deux identifiants MAL), **la plus stricte l'emporte** : `pornographic` > `erotica` > non marqué (SRC-05 CA1). Pour une même œuvre, la correction manuelle la plus récente l'emporte. Le classement précède le recalcul de `tag_frequencies` et `tag_corpus`, qui ne comptent que les œuvres `active` ;
   - **Mesures du premier classement sur la recette** (10/12/2026, release `2026-49` déjà importée, liste `1`, run GitHub Actions 48633153041, passage « liste seule ») : **1 847 œuvres reclassées** en 15 s côté base (chargement de la liste, classement, fréquences de tags). Résultat : **1 696 exclues** (V-02 : 1 690 sur `2026-47`, l'écart vient des entrées ajoutées depuis), **140 `erotica`** (114 par le tag, 26 par une correction de la liste), 11 œuvres non marquées par une correction de la liste. Ce sont les comptes de V-02, et 1 847 = 1 696 + 140 + 11 : aucune ligne n'a été écrite sans changer de classement. Les 37 corrections de la liste trouvent chacune leur œuvre (`unmatched_overrides = 0`). Aucune œuvre active ne porte le tag `hentai` sans correction (SRC-05 CA1). Le passage suivant (run 48643942113) a sauté la release sans rien écrire.
   - **Arrêt de la lecture** (correctif T-302, 10/12/2026) : quand la release est déjà importée, le job s'arrête après la ligne de métadonnées et doit annuler le téléchargement. Sans cette annulation, la connexion restait ouverte et le processus ne sortait pas : le premier passage ci-dessus a été coupé à la limite de 30 min du job, après avoir fini son travail en 2 min 36 s.
   - mise à jour de `anime_title_search` pour les œuvres concernées (titre d'abord, puis synonymes, 2.4) ; recalcul de `tag_frequencies` (par `unnest(tags)` sur les œuvres actives) et de `tag_corpus` (source `anime_dataset`).
   - **Mise en œuvre** (T-302) : les identifiants `dataset` attendus sont ceux des `source_ids` des lignes, chacun donné à une seule œuvre (la première ligne, si deux lignes partagent un identifiant). Après le transfert des fusionnées, une œuvre réécrite perd les identifiants absents de sa ligne, et un identifiant que la release donne à une autre œuvre (scission) change d'œuvre. Une œuvre retirée garde ses identifiants, ce qui permet sa réactivation. `tag_frequencies` et `tag_corpus` ne comptent que les œuvres `active` et ne sont écrits que si une valeur change. Les lignes de `anime_title_search` des œuvres retirées ou fusionnées restent, la recherche filtre sur `works.state`.
   Un échec annule la transaction : le catalogue précédent reste intact (SRC-01 CA2).
   **Durée des requêtes** : Supabase coupe une requête au-delà de **2 min** (`statement_timeout = 120000`, source `configuration file`, aucun réglage par rôle pour `app_import`). Le premier passage de recette (08/12/2026, release `2026-49`) a perdu l'application à cette limite, sur l'insertion des synonymes dans `anime_title_search`. Chaque transaction du passage hebdomadaire (application des différences, correspondances TMDB) fixe donc sa propre limite, `set local statement_timeout = '15min'` (`apps/jobs`, `importTransaction`), qui ne vaut que pour elle.
   **Mesures du premier import sur la recette** (09/12/2026, release `2026-49`, catalogue vide, run GitHub Actions 48296480692) :
   - 38 684 œuvres ajoutées, 28 913 scores. Import en **10 min 43 s**, correspondances TMDB en 2 min 20 s, job en 13 min 30 s (limite du job : 30 min). Le critère de 10 min de T-302 vise le passage hebdomadaire : ce premier import, le pire cas, le dépasse et c'est accepté. Une semaine ordinaire n'écrit qu'environ 1 100 à 1 600 entrées (V-01). Si elle dépasse aussi, l'import est à optimiser (piste : la recherche par titre et ses deux index GIN, étape coupée au premier passage) ;
   - **WAL** : 839 Mo (V-01 : environ 620 Mo en local). Dossier WAL de 755 Mo à la fin, base de 239 Mo, **pic de la base à 347 Mo** (usage disque Supabase, hors WAL et système). Le disque de 2 Go n'est pas menacé : le premier import se fait en une seule transaction, sans découpage par lots ;
   - **client** : `max: 1`, toutes les étapes sont séquentielles, bien en dessous des 15 connexions par rôle du pooler (D-42).
5. **Après la transaction** (compteurs ajoutés par T-302 : `reactivated`, `scores_updated` pour les lignes de score insérées, changées ou supprimées, `db_size_bytes`) : génération de `modifications.jsonl` (ODbL), publié en artefact de release GitHub (T-905, hors T-302) ; tables de travail vidées ; `job_runs` clos avec les compteurs (release, nouvelles, modifiées, inchangées, retirées, fusionnées, scores mis à jour, URL non reconnues, domaines d'images inconnus, version de la liste adulte `adult_list_version`, œuvres reclassées `reclassified`, corrections sans œuvre `unmatched_overrides`, version de la liste des libellés `tag_labels_version`, et `frequent_tags_unlabeled` : tags de `tag_frequencies` portés par au moins 1 % des œuvres actives qui n'ont ni groupe ni masquage, pour savoir quand compléter la liste après une mise à jour du socle, T-313) et la **taille de la base** (`pg_database_size`). Le contrôle quotidien alerte au-delà de **400 Mo** (D-38).
6. **Correspondances anime → TMDB** (D-41, V-03) : étape exécutée à **chaque passage hebdomadaire**, même quand l'étape 2 s'arrête sans écrire, car Wikidata et Anime-Lists évoluent indépendamment du socle. Elle a sa propre transaction : un échec ne touche ni le socle ni les correspondances existantes.
   - **Wikidata** : 3 requêtes SPARQL, une par clé (MAL `P4086`, AniList `P8729`, AniDB `P5646`), qui relèvent les identifiants TMDB série `P4983`, film `P4947` et saison `P12558`. Pour un élément « saison » sans série directe, la série vient de l'élément parent (`P179`). Les requêtes sont espacées d'au moins 60 s, avec un `User-Agent` explicite : le 29/11/2026, le point SPARQL limitait à 1 requête par minute (V-03 § 13.2). Les lignes sont rattachées aux œuvres par les identifiants `dataset` de `external_ids`.
   - **Anime-Lists** (si `TMDB_MAPPING_ANIME_LISTS = enabled`) : un téléchargement de `anime-list-master.xml` (branche `master` de `Anime-Lists/anime-lists`, environ 3,5 Mo), jamais écrit dans le dépôt ni publié (V-03 § 14.4). Son SHA-256 est noté dans `mapping_ref`. Règles de lecture (V-03 § 15.3) :
     - on lit seulement `anidbid`, `tmdbtv`, `tmdbseason`, `tmdboffset` et `tmdbid`, et on rattache par `external_ids` (`anidb`) ;
     - `tmdbtv` donne `tv`, avec la saison et le décalage (0 s'il est vide). Sinon, `tmdbid` donne `movie` ; s'il y a plusieurs films, on prend le premier et on compte le cas ;
     - `tmdbseason = a` (numérotation absolue) : série seule, sans saison ;
     - aucun appel à l'API TMDB ;
     - Une œuvre `Movie`, ou `Special` d'un seul épisode, rattachée à `tv:… S0` n'est pas écrite. T-308 cherche alors la fiche `movie` à la demande (V-03 § 6.2).
   - **Écriture** selon la priorité de 2.4 (`manual` > `wikidata` > `mapping` > `search`), sans réécrire les lignes inchangées.
     - Une ligne `wikidata` ou `mapping` absente de sa source est supprimée, mais **seulement si cette source a été lue en entier**. Une source en échec laisse ses lignes en place, et l'échec est compté.
     - `TMDB_MAPPING_ANIME_LISTS = disabled` supprime toutes les lignes `mapping`.
   - **Conflits** (décidé pour T-302) : une œuvre peut recevoir plusieurs valeurs d'une même source (par ses clés MAL, AniList ou AniDB, ou un élément Wikidata qui porte une série et un film, deux séries…). Si une seule de ces valeurs correspond au type de l'œuvre (`MOVIE` → `movie`, `TV`, `ONA`, `OVA`, `SPECIAL` → `tv`), elle est gardée. Sinon l'œuvre n'a pas de ligne de cette source, et la source suivante, puis la recherche, prennent le relais. La même règle s'applique aux entrées d'Anime-Lists d'une même œuvre. Une même valeur venue de plusieurs éléments Wikidata garde le plus petit `Q…` dans `mapping_ref`.
   - **Saison et décalage** : une ligne `wikidata` de saison garde le numéro de saison converti par l'API (`tmdb_season`, `tmdb_fetched_at`) tant que l'identifiant de saison ne change pas. Elle reçoit le décalage d'Anime-Lists quand Anime-Lists donne la même série et ce numéro de saison. Anime-Lists non lu en entier : le décalage déjà écrit reste. Anime-Lists désactivé : pas de décalage.
   - **Pas de réécriture** : une ligne n'est écrite que si sa valeur change (origine, série ou film, saison, identifiant de saison, décalage). `mapping_ref` et `checked_at` sont ceux de la dernière valeur écrite : une nouvelle version du fichier d'Anime-Lists ne réécrit rien.
   - **Exécution** (T-302) : une ligne `job_runs` à part (`job = 'tmdb_mapping'`). Une source non lue en entier (requête refusée après 2 nouvelles tentatives espacées de 70 s, réponse incomplète, fichier tronqué) garde ses lignes, l'autre source est écrite, puis l'exécution est notée `failed` avec `TMDB_SOURCE_UNAVAILABLE`, pour être vue. Une erreur imprévue donne `TMDB_MAPPING_FAILED`.
   - **Compteurs dans `job_runs`** : lignes par origine (`rows_<origine>`), `added`, `updated`, `deleted`, `multiple_movies`, `season_zero_movies_skipped`, `failed_sources`, `anime_lists` (`enabled` ou `disabled`), `wikidata_statements`, `anime_lists_entries`, et par source (`wikidata_…`, `mapping_…`) les conflits résolus par le type (`…_conflicts_resolved_by_type`), les conflits ignorés (`…_conflicts_ignored`) et un échantillon de 20 œuvres ignorées au plus (`…_conflicts_ignored_sample`, identifiants `source:valeur`, MAL d'abord).
7. **Point d'entrée** (T-302) : `apps/jobs/src/main.ts` (`pnpm --filter @torii/jobs start`) enchaîne l'import du socle puis l'étape 6, même après un échec ou une release déjà importée, avec un seul client `app_import` (`max: 1`, toutes les étapes sont séquentielles). Il sort en erreur si l'une des deux exécutions échoue.
