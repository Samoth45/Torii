> Copie de « specs-techniques, section 8 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 8. Exploitation

### 8.1 Workflows GitHub Actions
| Fichier | Déclencheur | Étapes |
|---|---|---|
| `ci.yml` | PR (vers `staging` ou `main`) | install → lint (ESLint + dependency-cruiser) → types → unitaires → intégration (Testcontainers) → stories → build → Playwright (`SOURCES_MODE=fixtures`) → `pnpm traceability` (contrôle par tâche sur les branches `task/*`, D-31) → aperçu du **front seul**, branché sur l'API de recette, sans connexion (D-28) |
| `deploy-staging.yml` | push sur `staging` | mêmes vérifications → `drizzle-kit migrate` (recette) → déploiement api puis web sur les **domaines fixes de recette** (D-28) |
| `deploy.yml` | push sur `main` | mêmes vérifications → `drizzle-kit migrate` (prod) → `vercel deploy --prod` (api puis web) |
| `dataset-import.yml` | hebdomadaire (lundi 04:17 UTC) + manuel | import du socle puis correspondances TMDB (`apps/jobs`, `pnpm --filter @torii/jobs start`) sur la prod puis la recette, un job par environnement. Le job de prod attend `PROD_ENABLED`. Celui de recette tourne même si la prod a échoué |
| `job-check.yml` | quotidien (07:43 UTC) | échec si `cleanup` > 26 h ou `dataset_import` ou `tmdb_mapping` > 8 j sans succès, ou dernier statut `failed` ; appel `/api/health` en prod **et** en recette (cet appel maintient la base de recette active, D-28) |
| `backup.yml` *(dans le dépôt privé `backups`, pas dans ce repo ; lancement public)* | quotidien | `pg_dump` (`app_backup`) → `age` → commit ; rotation 30 j ; restauration mensuelle sur la recette |

- **Mise en œuvre** (T-109) : les vérifications communes sont dans `checks.yml` (`workflow_call`), appelé par les trois workflows. Elles commencent par `pnpm ci:fixtures-mode`, qui échoue si `SOURCES_MODE` n'est pas `fixtures` (NFR-MAINT-02). Les étapes stories et Playwright s'ajouteront avec T-202 et les tests de bout en bout. Les déploiements passent par la CLI Vercel (`vercel pull` → `vercel build` → `vercel deploy --prebuilt`, action locale `.github/actions/vercel-deploy`). La recette reçoit ses domaines fixes par `vercel alias set`. Après le déploiement de recette, `pnpm --filter @torii/api test:smoke` appelle `/api/health` et la route de diagnostic de l'IP (D-47) par le domaine du front. `codeql.yml` analyse le code et les workflows, sauf les scripts jetables de `docs/verifications/` (`.github/codeql/codeql-config.yml`), qui ne font pas partie du produit. Dependabot ouvre ses PR vers `staging`. Tant que la variable de dépôt `PROD_ENABLED` ne vaut pas `true` (posée par T-1004), `deploy.yml` fait les vérifications puis saute migrations et déploiements, avec un message dans le résumé du workflow.
- **Piège GitHub** : dans un dépôt public, les workflows planifiés (`dataset-import.yml` **et** `job-check.yml`) sont désactivés après 60 jours sans commit. GitHub prévient par e-mail ; un commit ou une réactivation manuelle les relance. La supervision elle-même peut donc s'arrêter : à surveiller pendant les périodes sans développement.
- Les **cron Vercel ne s'exécutent qu'en production** : la purge quotidienne ne tourne pas en recette (d'où l'appel quotidien de `job-check.yml`).

### 8.2 Purges quotidiennes (`/api/internal/cleanup`, cron Vercel `0 3 * * *`, rôle `app_jobs`)
1. Comptes inactifs : `last_active_at < now() − 2 ans` → `delete from users` (cascade) (ACC-07).
2. Tombstones : entrées supprimées (`isDeleted`, D-05) avec `deleted_at < now() − 90 j` → suppression physique ; `users.tombstones_purged_through = max(version purgée)`.
3. Sessions expirées ou révoquées depuis plus de 7 j.
4. Appareils `last_seen_at < now() − 200 j`.
5. `server_errors` > 30 j ; `job_runs` > 180 j ; `manga_snapshots` dont `refreshed_at < now() − 30 j` **et** qu'aucune entrée visible (`not isDeleted`) ne référence (les lignes `works` et `external_ids` sont conservées).
6. Informations TMDB (API Terms of Use 1.C, V-09) : `anime_tmdb_links` dont `tmdb_fetched_at < now() − 6 mois` → ligne `search` supprimée ; autre origine : `tmdb_season` et `tmdb_fetched_at` remis à `null` (2.4).
Par lots de 1 000, trace dans `job_runs` ; < 60 s attendu.

### 8.3 `vercel.json`
- api : `{ "regions": ["cdg1"], "crons": [{ "path": "/api/internal/cleanup", "schedule": "0 3 * * *" }] }`.
- web : `{ "regions": ["cdg1"] }`.
- **Région aussi réglée sur les projets** (constaté le 05/12/2026, T-109) : avec `vercel deploy --prebuilt`, le premier déploiement de recette a tourné en `iad1` malgré `vercel.json`. La région par défaut des fonctions de chaque projet est donc fixée à `cdg1` (`serverlessFunctionRegion`, `PATCH /v9/projects/{nom}`). `vercel.json` la garde aussi, pour le cas où le projet serait recréé.
- **Premier déploiement = production** : Vercel promeut en production le premier déploiement d'un projet qui n'en a pas, même lancé sans `--prod`. Pour `torii-app`, c'est un aperçu de PR, pour `torii-app-api` le premier déploiement de recette. Ces deux productions de fortune sont gardées jusqu'à T-1004 pour réserver les domaines `torii-app.vercel.app` et `torii-app-api.vercel.app`. Elles n'ont aucune variable et répondent 500.
- Les deux : `engines.node: "26.x"` dans `package.json`, et `"git": { "deploymentEnabled": false }` : aucun déploiement automatique par l'intégration Git de Vercel, tout passe par GitHub Actions (8.1).
- Projets : *Root Directory* `apps/web` et `apps/api`. L'API utilise le préréglage NestJS de Vercel (point d'entrée `src/main.ts`).
- Recette : branche `staging` associée à des domaines fixes dans les deux projets Vercel ; protection des déploiements active, contournée par le proxy avec le jeton d'automatisation (D-28).

### 8.4 Réglages Supabase (recette et prod)
- **« Enforce SSL » activé** (Database settings) : sans ce réglage, le pooler accepte les connexions en clair (V-04 § 3.4). Les clients se connectent tous avec `ssl: 'require'` (2.10).
- Secrets des workflows : `MIGRATION_DATABASE_URL_*` et `IMPORT_DATABASE_URL_*` pointent vers le **pooler en mode session (port 5432)** ; la connexion directe (IPv6 seulement) échoue depuis les runners GitHub (V-04 § 5).
- Variables de l'API (`DATABASE_URL`, `JOBS_DATABASE_URL`) : pooler en **mode transaction (port 6543)**, utilisateur `<rôle>.<project-ref>`.
- **Mots de passe des rôles applicatifs** (T-106) : la migration crée `app_api`, `app_jobs` et `app_import` sans mot de passe. Après la première migration d'un projet, le poser une fois dans l'éditeur SQL de Supabase (`alter role app_api password '…'`, un mot de passe aléatoire par rôle et par projet), puis le reporter dans la variable ou le secret correspondant. Le changer de la même façon.

### 8.5 Réglages Sentry (organisation, donc recette et prod)
Posés au niveau de l'**organisation** (Organization Settings > Security & Privacy), car ils l'emportent sur ceux des projets. Ils complètent la configuration du SDK (7.6), qui ne peut pas les remplacer (V-05 § 5) :
- **Data Scrubbing** : nettoyage côté serveur et règles par défaut actifs ; **stockage des adresses IP empêché**. C'est une défense en profondeur, puisque le SDK envoie déjà `infer_ip: never`.
- **Advanced Data Scrubbing** : règle **`[Remove] [Anything] from [$user.geo.**]`**. Sans elle, Sentry stocke une géolocalisation au niveau de la ville, déduite de l'IP de connexion, même quand le stockage des IP est empêché (mesuré, V-05 § 5).
- **Fonctions d'IA de Sentry désactivées** : la liste des sous-traitants de Sentry comprend des fournisseurs d'IA aux États-Unis (V-05 § 1.2).
- Région de données **UE** (`de.sentry.io`, Francfort), choisie à la création de l'organisation et non modifiable.

### 8.6 Réglages Upstash (base unique, recette et prod)
Base créée **directement sur upstash.com** (offre gratuite), pas via la Vercel Marketplace (D-44, V-06 § 4) :
- **Région** : Francfort (`eu-central-1`), **sans région de lecture** (D-01).
- **Éviction activée** (Configuration > Eviction ; désactivée par défaut, une base pleine refuserait les écritures). Toutes les clés ont un TTL, donc l'éviction touche d'abord le cache.
- Variables `UPSTASH_REDIS_REST_URL` et `_TOKEN` posées **à la main** dans les projets Vercel (Production et Preview), avec `REDIS_PREFIX` (9).
- **Inscription aux notifications de trust.upstash.com** (nouveaux sous-traitants, 5 jours pour objecter, DPA § 9.2).
- **Quota** à surveiller dans la console : 500 000 commandes par mois ; au-delà, les commandes renvoient une erreur et l'API passe en mode dégradé (4.4). Une base gratuite est archivée après 30 jours d'inactivité : le contrôle quotidien (8.1) maintient la recette et la prod actives.

### 8.7 Usage Vercel (offre Hobby)
- **CDN Requests** (1 000 000 par mois en Hobby) : chaque couverture MangaDex non gardée par le navigateur en consomme une, cache CDN compris (D-45). C'est la ressource Vercel la plus exposée. À suivre dans **Usage**, avec Fast Data Transfer (100 Go), Fast Origin Transfer (10 Go) et les invocations (1 000 000), que la route relais ne consomme qu'aux MISS. En Hobby, une ressource dépassée est suspendue jusqu'à 30 jours (V-07 § 8.3).
- Le cache CDN est vidé à chaque déploiement (la clé de cache inclut le déploiement) : après un déploiement, chaque couverture repasse une fois par MangaDex.
