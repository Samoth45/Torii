> Copie de « specs-techniques, section 9 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 9. Variables d'environnement
Validées au démarrage par un schéma Zod (`common/config`) : l'app refuse de démarrer si une variable manque.

### 9.1 apps/web
| Variable | Dev | CI | Aperçu de PR | Recette | Prod |
|---|---|---|---|---|---|
| `APP_ENV` | `dev` | `ci` | `preview` | `staging` | `prod` |
| `API_ORIGIN` (destination du proxy) | `http://localhost:4000` | `http://localhost:4000` | domaine fixe de l'API de recette | domaine fixe de l'API de recette | URL `vercel.app` de l'API de prod |
| `PROXY_SECRET` | valeur locale | valeur de test | secret recette | secret recette | secret prod |
| `AUTH_ENABLED` | `true` | `true` | **`false`** | `true` | `true` |
| `VERCEL_PROTECTION_BYPASS` | — | — | jeton d'automatisation du projet api de recette | jeton d'automatisation du projet api de recette | — |
| `IMAGE_PROXY_SECRET` (= api ; signature des URL de couverture, D-45) | valeur locale | valeur de test | secret recette | secret recette | secret prod |
| `MANGADEX_USER_AGENT` (= api ; route relais des couvertures) | `Torii-dev/0.1 (contact)` | — | `…-staging` | `…-staging` | `…/1.0 (contact)` |
| `NEXT_PUBLIC_SENTRY_DSN` (région UE seulement, D-43 ; les tests Playwright construisent l'app avec un DSN factice) | vide | vide | vide | DSN (`staging`) | DSN (`prod`) |
| `SENTRY_AUTH_TOKEN` (build, secret GitHub : `vercel pull` ne lit pas les secrets de Vercel) | — | — | — | secret | secret |
| `SENTRY_ORG` / `SENTRY_PROJECT` (build, T-110) | — | — | — | `samoth45` / `torii-web` | `samoth45` / `torii-web` |

Le front valide ses variables serveur au démarrage (`apps/web/src/config/env.ts`, appelé par `instrumentation.ts`, T-107), avec les mêmes règles que l'API (noms sans valeurs, variables ajoutées par chaque tâche). `VERCEL_PROTECTION_BYPASS` est exigé en recette et dans les aperçus seulement. Dans Vercel, les aperçus de PR et la recette partagent les variables *Preview* du projet `web`. Seuls `APP_ENV` et `AUTH_ENABLED` diffèrent : ils ne sont pas définis dans Vercel, les workflows les passent au déploiement (`vercel deploy --env`, T-109). Le projet `api` n'a pas d'aperçu : ses variables *Preview* sont celles de la recette. `MANGADEX_USER_AGENT` est exigé partout sauf en CI. Les secrets (`PROXY_SECRET`, `IMAGE_PROXY_SECRET`, `CRON_SECRET`) font au moins 32 caractères.

### 9.2 apps/api
| Variable | Dev | CI | Recette | Prod |
|---|---|---|---|---|
| `APP_ENV` | `dev` | `ci` | `staging` | `prod` |
| `APP_ORIGIN` | `http://localhost:3000` | `http://localhost:3000` | `https://torii-app-staging.vercel.app` (D-37) | `https://torii-app.vercel.app` (D-37) |
| `DATABASE_URL` (`app_api`, pooler transaction) | Postgres Docker | Testcontainers | Supabase recette | Supabase prod |
| `JOBS_DATABASE_URL` (`app_jobs`) | idem | idem | idem | idem |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | serverless-redis-http | Testcontainers (serverless-redis-http) | Upstash (base unique, Francfort, posée à la main : 8.6) | Upstash (base unique, Francfort, posée à la main : 8.6) |
| `REDIS_PREFIX` | `dev` | `ci` | `staging` | `prod` |
| `DISCORD_CLIENT_ID` / `_SECRET` | appli Discord de test | factice (OAuth simulé) | appli Discord de test | appli Discord de prod |
| `DISCORD_REDIRECT_URI` (même valeur à l'autorisation et à l'échange du code ; appli de test : deux URLs enregistrées, localhost en `http` acceptée par le portail, V-09 § 4.4) | `http://localhost:3000/api/auth/discord/callback` | — | `https://torii-app-staging.vercel.app/api/auth/discord/callback` | `https://torii-app.vercel.app/api/auth/discord/callback` |
| `COOKIE_SECRET` | aléatoire | aléatoire | secret | secret |
| `PROXY_SECRET` | = web | = web | = web | = web |
| `CRON_SECRET` | aléatoire | aléatoire | secret | secret |
| `RATE_LIMIT_SALT` | aléatoire | aléatoire | secret | secret |
| `TMDB_API_TOKEN` (jeton de lecture, en-tête `Authorization: Bearer`, exigé avec `SOURCES_MODE=live` et `SOURCE_TMDB=enabled`) | jeton perso | — | jeton | jeton |
| `SOURCE_TMDB` (`disabled` : ni synopsis ni bannière TMDB, disponibilité inconnue, T-308) | `enabled` | `enabled` | `enabled` | `enabled` |
| `MANGADEX_USER_AGENT` | `Torii-dev/0.1 (contact)` | — | `…-staging` | `…/1.0 (contact)` |
| `IMAGE_PROXY_SECRET` (= web ; signature des URL de couverture, D-45) | valeur locale | valeur de test | secret recette | secret prod |
| `SOURCES_MODE` | `live` ou `fixtures` | **`fixtures`** (obligatoire) | `live` | `live` |
| `SOURCE_JIKAN` | `enabled` | `enabled` | `enabled` | `enabled` |
| `JIKAN_BASE_URL` (contrat Jikan v4 ; instance : Tenrai, ADR-029) | `https://api.tenrai.org/v1` | — (fixtures) | `https://api.tenrai.org/v1` | `https://api.tenrai.org/v1` |
| `SENTRY_DSN` (région UE seulement, D-48) | vide | vide | DSN | DSN |
| `DIAGNOSTICS_TOKEN` (route de diagnostic de l'IP, D-47) | — (route muette) | — (les tests posent le leur) | secret | **jamais défini** (route absente) |
| `PORT` (facultatif, `node dist/main.js`) | `4000` (défaut) | — (tests : port libre) | — | — |

L'API valide ses variables au démarrage (`apps/api/src/common/config/env.ts`) et refuse de démarrer si l'une manque ou est invalide. Le message nomme les variables, jamais leurs valeurs. Le schéma n'exige que les variables déjà utilisées par le code (T-104 : `APP_ENV`, `APP_ORIGIN`, `DATABASE_URL`, `JOBS_DATABASE_URL`, `UPSTASH_REDIS_REST_URL` / `_TOKEN`, `REDIS_PREFIX`, puis T-107 : `PROXY_SECRET`, `CRON_SECRET`, d'au moins 32 caractères, puis T-109 : `DIAGNOSTICS_TOKEN`, facultatif, d'au moins 32 caractères, puis T-305 : `SOURCES_MODE`, `IMAGE_PROXY_SECRET`, d'au moins 32 caractères, et `MANGADEX_USER_AGENT`, exigé partout sauf en CI, puis T-307 : `SOURCE_JIKAN` et `JIKAN_BASE_URL`, puis T-308 : `SOURCE_TMDB` et `TMDB_API_TOKEN`). Chaque tâche ajoute les siennes au schéma et à `.env.example`.

### 9.3 apps/jobs et GitHub Actions (secrets)
| Secret | Usage |
|---|---|
| `IMPORT_DATABASE_URL_PROD` / `_STAGING` | `app_import`, pooler session (port 5432). `dataset-import.yml` les passe au job sous le nom `IMPORT_DATABASE_URL`, avec `GITHUB_TOKEN` (jeton du workflow, pour l'API des releases). Le job valide ses variables au démarrage (`apps/jobs/src/config/env.ts`) |
| `MIGRATION_DATABASE_URL_PROD` / `_STAGING` | rôle propriétaire, migrations, pooler session (port 5432 ; la connexion directe est en IPv6 seulement, V-04) |
| `JOBS_USER_AGENT` (variable, pas un secret) | nom de client explicite envoyé à GitHub, Wikidata et Anime-Lists par le passage hebdomadaire (V-03 § 13.2). L'adresse de la release `latest` de cedya77 est une constante du code (T-302) |
| `TMDB_MAPPING_ANIME_LISTS` (variable, pas un secret) | `enabled` ou `disabled` : Anime-Lists/anime-lists dans les correspondances anime → TMDB. `disabled` supprime les lignes `mapping` au passage suivant (D-41, V-03 § 14.4) |
| `HEALTH_URL_PROD` / `_STAGING`, `PROXY_SECRET_PROD` / `_STAGING` | contrôle quotidien (et maintien en activité de la recette) |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID_WEB`, `VERCEL_PROJECT_ID_API` | déploiements |
| `PROD_ENABLED` (variable) | `true` quand la prod existe (T-1004). Absente : `deploy.yml` saute migrations et déploiements |
| `STAGING_WEB_DOMAIN`, `STAGING_API_DOMAIN` (variables, pas des secrets) | domaines fixes de recette, sans protocole (D-28, D-37), donnés à `vercel alias set` |
| `DIAGNOSTICS_TOKEN_STAGING` | = `DIAGNOSTICS_TOKEN` de l'API de recette : test de fumée de `deploy-staging.yml` (D-47) |
| `VERCEL_PROTECTION_BYPASS_WEB_STAGING` | jeton d'automatisation du projet `web`, si la protection des déploiements y est active : test de fumée de `deploy-staging.yml` |
| *(lancement public)* `BACKUP_DATABASE_URL`, `AGE_RECIPIENT`, `BACKUPS_REPO_TOKEN` | sauvegardes |

`.env.example` par app, sans secret ; détection de secrets activée (ADR-025).

En local, les variables sont dans le `.env` de la racine (format dotenv, une valeur avec des espaces entre guillemets). L'API et `db:local-roles` le lisent avec `node --env-file-if-exists`. `apps/web` ne le peut pas : `next dev` transmet les options de son processus à son serveur enfant par `NODE_OPTIONS`, où Node refuse cette option. Son `next.config.ts` charge donc ce fichier avec `process.loadEnvFile`, en phase de développement seulement (`src/config/load-root-env.ts`, corrigé avec T-209). Une variable déjà posée garde sa valeur. Le build ne lit que l'environnement (CI, Vercel, Playwright).
