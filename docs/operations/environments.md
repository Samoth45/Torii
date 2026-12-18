# Environnements cloud : réglages et mise en route (T-109)

Ce guide décrit les réglages faits **à la main** dans Vercel, Supabase, Upstash, Discord et GitHub pour la recette et la production. Les workflows (`.github/workflows/`) supposent que tout ceci est en place. Références : ADR-025, D-28, D-37, D-42, D-44, D-47, specs 8 et 9.

Les secrets ne passent jamais par Claude ni par le dépôt. Ils vont directement de la console d'origine vers Vercel ou GitHub.

## 0. Vue d'ensemble

| | Recette | Production |
|---|---|---|
| Branche | `staging` (`deploy-staging.yml`) | `main` (`deploy.yml`) |
| Front | `https://torii-app-staging.vercel.app` | `https://torii-app.vercel.app` (T-1004) |
| API | `https://torii-app-api-staging.vercel.app` | `https://torii-app-api.vercel.app` |
| Base | projet Supabase de recette, Paris | projet Supabase de prod, Paris |
| Redis | base Upstash unique, préfixe `staging` | même base, préfixe `prod` |
| Discord | application de test | application de prod (T-1004) |
| Aperçus de PR | front seul, branché sur l'API de recette, `AUTH_ENABLED=false` | — |

## 1. Vercel

### 1.1 Équipe et jeton
- Scope : l'équipe Hobby `samoth-dev` (Vercel n'accepte pas le compte personnel comme scope, V-04 § 6.1).
- Créer un jeton (Account Settings > Tokens), portée limitée à l'équipe. Le poser dans le secret GitHub `VERCEL_TOKEN`.
- `VERCEL_ORG_ID` : identifiant de l'équipe (Team Settings > General > Team ID).

### 1.2 Deux projets
**Fait le 05/12/2026** avec la CLI et l'API REST de Vercel (`vercel project add`, puis `PATCH /v9/projects/{nom}`). Les projets ne sont **pas reliés au dépôt Git** : les déploiements viennent de GitHub Actions, et `vercel.json` coupe de toute façon les déploiements Git (`git.deploymentEnabled: false`). `torii.vercel.app` et `torii-api.vercel.app` étant pris, les projets s'appellent `torii-app` et `torii-app-api` (D-37).

| Réglage | `web` | `api` |
|---|---|---|
| Nom | `torii-app` (`prj_8P889d2sW8w476Re8IDsazfiTv3P`) | `torii-app-api` (`prj_oeFd9Zo8Oh44azIYQ7DpHMXHjcGr`) |
| Domaine de production | `torii-app.vercel.app` | `torii-app-api.vercel.app` |
| Framework Preset | Next.js | NestJS |
| Root Directory | `apps/web` | `apps/api` |
| Include files outside the root directory | oui (monorepo pnpm) | oui |
| Node.js Version | 26.x | 26.x |
| Région des fonctions | `cdg1` (réglage du projet et `vercel.json`) | `cdg1` (idem) |

**Deux constats du premier déploiement de recette** (05/12/2026, specs 8.3) :
- la région `cdg1` de `vercel.json` n'a pas été appliquée au déploiement `--prebuilt`, qui a tourné en `iad1`. La région par défaut des deux projets a été fixée à `cdg1` par l'API (`serverlessFunctionRegion`).
- le premier déploiement de chaque projet est devenu la production (un aperçu de PR pour `torii-app`, la recette pour `torii-app-api`), sans variables. Gardés jusqu'à T-1004 pour réserver les domaines.

Relever le Project ID de chacun (Settings > General) dans `VERCEL_PROJECT_ID_WEB` et `VERCEL_PROJECT_ID_API`.

**Préréglage NestJS de Vercel** (constaté au premier déploiement de recette, 05/12/2026) : il compile lui-même `src/main.ts`, et refuse un point d'entrée qui n'importe pas NestJS directement (« No entrypoint found which imports nestjs »). `main.ts` construit donc l'app avec `NestFactory`. Le lanceur de Vercel intercepte aussi `listen()` : un `await app.listen()` au niveau supérieur du module empêche son chargement de finir, et chaque requête échoue sur « Application initialization timed out » puis un SIGKILL (constaté le 06/12/2026). `main.ts` lance donc `bootstrap()` sans l'attendre. Le port n'y est pour rien : un essai avec `PORT=3000` n'a rien changé. La variable `PORT=3000` est restée dans l'environnement Preview de `torii-app-api`, sans effet connu. Elle est gardée par prudence, et doit être reprise en prod si elle s'avère utile (T-1004). Les dépendances de la fonction sont envoyées depuis le dépôt (`filePathMap` de `.vercel/output`), avec les liens symboliques de pnpm.

### 1.3 Protection des déploiements
**Fait le 05/12/2026** : protection Standard active sur les deux projets, un jeton d'automatisation par projet, créé par `PATCH /v1/projects/{nom}/protection-bypass` et transmis sans affichage.

- Laisser **Standard Protection** sur les deux projets (aperçus et recette protégés, prod publique).
- Projet `torii-app-api` : Settings > Deployment Protection > **Protection Bypass for Automation**, créer un jeton. Le poser dans la variable `VERCEL_PROTECTION_BYPASS` du projet `torii-app` (environnement Preview). Le proxy l'envoie dans `x-vercel-protection-bypass` (D-28).
- Projet `torii-app` : créer aussi un jeton d'automatisation, et le poser dans le secret GitHub `VERCEL_PROTECTION_BYPASS_WEB_STAGING`. Le test de fumée en a besoin pour passer la protection du front de recette.

### 1.4 Domaines fixes de recette
- Retenus le 05/12/2026 : `torii-app-staging.vercel.app` (front) et `torii-app-api-staging.vercel.app` (API). Ils répondaient alors « DEPLOYMENT_NOT_FOUND », ce qui indique que personne ne les sert, sans garantir qu'ils sont réservables.
- Poser les deux noms, **sans protocole**, dans les variables GitHub `STAGING_WEB_DOMAIN` et `STAGING_API_DOMAIN`. Le premier `deploy-staging.yml` réussi les réserve avec `vercel alias set`.
- **Le domaine de recette n'est fixé qu'après ce premier déploiement.** Les URLs de redirection Discord (§ 4) et `APP_ORIGIN` en dépendent. Si l'alias est refusé, choisir une variante sans le mot « discord », puis mettre à jour D-37, 9.1, 9.2 et ce guide.

### 1.5 Variables d'environnement
**Environnement Preview fait le 05/12/2026** (CLI, secrets lus un par un dans `.env` et passés par un tube). Les `DISCORD_*` restent à poser par le porteur du projet (§ 4).

Les secrets en type **Sensitive** (illisibles après saisie), les autres valeurs en type **Config**. `APP_ENV` et `AUTH_ENABLED` du projet `torii-app` ne sont **pas** définies dans Vercel : les workflows les passent au déploiement (9.1).

Projet `torii-app`, environnement **Preview** (partagé par la recette et les aperçus de PR) :

| Variable | Valeur |
|---|---|
| `API_ORIGIN` | `https://<STAGING_API_DOMAIN>` |
| `PROXY_SECRET` | secret de recette (= `api`) |
| `IMAGE_PROXY_SECRET` | secret de recette (= `api`) |
| `VERCEL_PROTECTION_BYPASS` | jeton d'automatisation du projet `torii-app-api` (§ 1.3) |
| `MANGADEX_USER_AGENT` | `Torii-staging/0.1 (https://github.com/Samoth45/Torii)` |

Projet `torii-app-api`, environnement **Preview** (= la recette, le projet n'a pas d'aperçu) :

| Variable | Valeur |
|---|---|
| `APP_ENV` | `staging` |
| `APP_ORIGIN` | `https://<STAGING_WEB_DOMAIN>` |
| `DATABASE_URL` | `app_api`, pooler en mode transaction (port 6543), § 2 |
| `JOBS_DATABASE_URL` | `app_jobs`, pooler en mode transaction (port 6543) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | § 3 |
| `REDIS_PREFIX` | `staging` |
| `PROXY_SECRET`, `CRON_SECRET`, `RATE_LIMIT_SALT` | secrets de recette, 32 caractères au moins (`openssl rand -base64 32`). `RATE_LIMIT_SALT` (T-113) hache l'IP des visiteurs dans les clés de limitation : le changer remet les compteurs à zéro, sans autre effet |
| `DIAGNOSTICS_TOKEN` | secret de recette (D-47), même valeur que le secret GitHub `DIAGNOSTICS_TOKEN_STAGING` |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI` | § 4 (lues par T-502) |
| `SOURCES_MODE` | `live` (T-305) |
| `IMAGE_PROXY_SECRET` | secret de recette, **même valeur** que dans `torii-app` (signature des couvertures, D-45, T-305) |
| `MANGADEX_USER_AGENT` | `Torii-staging/0.1 (https://github.com/Samoth45/Torii)` (T-305) |
| `JIKAN_BASE_URL` | `https://api.tenrai.org/v1` (T-307, ADR-029). **Obligatoire** avec `SOURCES_MODE=live` : sans elle, l'API refuse de démarrer |
| `SOURCE_JIKAN` | facultative, `enabled` par défaut. `disabled` coupe l'enrichissement des fiches anime (SRC-04) |
| `TMDB_API_TOKEN` | jeton de lecture TMDB (« API Read Access Token », `themoviedb.org/settings/api`, V-09 § 3.6), en secret (T-308). **Obligatoire** avec `SOURCES_MODE=live` et `SOURCE_TMDB=enabled` : sans lui, l'API refuse de démarrer. À poser **avant** le déploiement de T-308 |
| `SOURCE_TMDB` | facultative, `enabled` par défaut. `disabled` coupe le synopsis français, la bannière et « Où regarder » (SRC-04) |

Environnement **Production** des deux projets : valeurs de prod de 9.1 et 9.2, posées par T-1004. **Ne jamais définir `DIAGNOSTICS_TOKEN` en production.**

## 2. Supabase

Pour chaque projet (recette, puis prod) :
1. Créer le projet en région **Paris (`eu-west-3`)**.
2. Database settings : activer **Enforce SSL** (D-42, V-04 § 3.4).
3. Connect > Session pooler (port **5432**) : l'URL du rôle `postgres` va dans le secret GitHub `MIGRATION_DATABASE_URL_STAGING` (ou `_PROD`). La connexion directe est en IPv6 seulement et échoue depuis GitHub Actions (V-04 § 5).
4. Après la **première migration** (premier `deploy-staging.yml`), poser les mots de passe des rôles applicatifs dans l'éditeur SQL, un mot de passe aléatoire par rôle (8.4) :
   `alter role app_api password '…';` puis de même pour `app_jobs` et `app_import`.
5. Construire `DATABASE_URL` et `JOBS_DATABASE_URL` sur le pooler en mode transaction (port **6543**), utilisateur `<rôle>.<project-ref>`, et les poser dans le projet `torii-app-api` (§ 1.5).

Conséquence : au tout premier déploiement de recette, l'API démarre sans mot de passe valide et le test de fumée échoue. Poser les mots de passe, puis relancer le workflow (Re-run failed jobs).

## 3. Upstash

Base **unique** pour tous les environnements, avec un préfixe par environnement (ADR-009). C'est la base créée pour V-06, réutilisée. À vérifier dans sa console (D-44, 8.6) :
1. Région **Francfort (`eu-central-1`)**, sans région de lecture (D-01).
2. Configuration > **Eviction** : activée.
3. Copier `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN` dans le projet `torii-app-api` (Preview et Production), avec `REDIS_PREFIX` propre à chaque environnement.
4. S'inscrire aux notifications de **trust.upstash.com** (nouveaux sous-traitants).
5. Mesurer la latence depuis `cdg1` (§ 7).

## 4. Application Discord de test

À faire par le porteur du projet. Le secret ne passe que du portail Discord vers Vercel.

**URLs de redirection** (9.2, V-09 § 4.4), à saisir **après** avoir fixé le domaine de recette (§ 1.4) :
- `http://localhost:3000/api/auth/discord/callback`
- `https://torii-app-staging.vercel.app/api/auth/discord/callback`

Étapes :
1. `https://discord.com/developers/applications` > **New Application**.
2. **Nom** : `Torii (recette)`. Il ne doit pas suggérer un lien avec Discord (V-09 § 4.6).
3. General Information > **Description**, exacte (Developer Terms 1.b). Proposition : « Environnement de test de Torii, un suivi d'anime et de manga. La connexion ne demande que l'accès identify : Torii garde l'identifiant et le pseudo Discord. »
4. OAuth2 > **Redirects** : ajouter les deux URLs ci-dessus, à l'identique. Enregistrer.
5. OAuth2 > laisser **Public Client** désactivé (l'échange du code utilise le secret, D-03). Ne pas créer de bot.
6. Scopes : rien à régler dans le portail. L'API demandera `identify` seulement dans l'URL d'autorisation (T-502). Le générateur d'URL OAuth2 du portail ne sert pas.
7. OAuth2 > **Client ID** : le copier dans `DISCORD_CLIENT_ID` du projet `torii-app-api` (Preview).
8. OAuth2 > **Reset Secret** : copier le secret affiché une seule fois directement dans `DISCORD_CLIENT_SECRET` du projet `torii-app-api` (Preview, type Sensitive). Ne le coller nulle part ailleurs.
9. `DISCORD_REDIRECT_URI` du projet `torii-app-api` (Preview) : l'URL de recette ci-dessus.
10. **URL de la politique de confidentialité** : saisie par T-901, quand la page existera (Developer Terms 5.a). D'ici là, ne pas ouvrir la recette à d'autres personnes.

**Fait le 05/12/2026** : application créée et URLs de redirection saisies par le porteur du projet. `DISCORD_CLIENT_ID` et `DISCORD_REDIRECT_URI` (Config) et `DISCORD_CLIENT_SECRET` (Sensitive) posés dans `torii-app-api`, environnement Preview, depuis `.env` sans affichage.

La connexion de bout en bout est vérifiée par T-502.

## 5. GitHub

### 5.1 Secrets et variables (Settings > Secrets and variables > Actions)
**Fait le 05/12/2026** avec `gh secret set` et `gh variable set`, sauf `MIGRATION_DATABASE_URL_PROD` et `PROD_ENABLED` (T-1004).


| Nom | Type | Contenu |
|---|---|---|
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID_WEB`, `VERCEL_PROJECT_ID_API` | secrets | § 1 |
| `MIGRATION_DATABASE_URL_STAGING`, `MIGRATION_DATABASE_URL_PROD` | secrets | § 2 |
| `DIAGNOSTICS_TOKEN_STAGING` | secret | = `DIAGNOSTICS_TOKEN` de l'API de recette |
| `VERCEL_PROTECTION_BYPASS_WEB_STAGING` | secret | § 1.3 |
| `SENTRY_AUTH_TOKEN` | secret | jeton d'organisation Sentry, envoi des source maps au build du front (T-110, `sentry.md` § 3) |
| `STAGING_WEB_DOMAIN`, `STAGING_API_DOMAIN` | variables | § 1.4 |
| `PROD_ENABLED` | variable | absente jusqu'à T-1004, puis `true`. Sans elle, `deploy.yml` saute migrations et déploiements |

Les environnements GitHub `staging` et `production` sont créés au premier passage des workflows.

### 5.2 Sécurité du dépôt (ADR-025)
- **Secret scanning** et **push protection** : déjà actifs (relevé le 05/12/2026).
- **Dependabot security updates** : à activer (Settings > Code security). Les mises à jour de versions viennent de `.github/dependabot.yml`, en PR vers `staging`.
- **CodeQL** : laisser le « default setup » désactivé, l'analyse passe par `.github/workflows/codeql.yml`.

### 5.3 Protection des branches
Pour `staging` et `main` : exiger une PR et le statut `checks / checks` avant la fusion. Le contrôle par tâche de la traçabilité est alors bloquant en CI (specs 10).

## 6. Premier déploiement de recette

1. § 1 à § 5 faits, sauf les mots de passe des rôles (§ 2.4).
2. Fusionner la PR de T-109 dans `staging` : `deploy-staging.yml` migre, déploie l'API puis le front, réserve les domaines.
3. Le test de fumée échoue (rôles sans mot de passe) : poser les mots de passe (§ 2.4 et 2.5), relancer les jobs échoués.
4. Le test de fumée doit passer :
   - `[ADR-025] staging answers /api/health through its fixed domain`
   - `[NFR-SEC-03] staging sees the real visitor ip and ignores a forged header`. S'il échoue sur l'IP, appliquer le repli de D-26 (`x-real-ip` dans `proxy.ts`) et noter le résultat dans D-26.
5. Saisir les URLs de redirection Discord (§ 4) une fois le domaine confirmé.

## 7. Mesure de la latence Redis depuis `cdg1` (V-06 § 3.1, ADR-022)

Fonction jetable : `docs/operations/scripts/redis-latency/`.
1. Depuis ce dossier : `pnpm dlx vercel@68.6.0 link` vers un projet temporaire `torii-t109-redis` de l'équipe `samoth-dev`.
2. Variables (Production, Sensitive) : `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `PROBE_TOKEN` (aléatoire).
3. `pnpm dlx vercel@68.6.0 deploy --prod`, puis appeler `/api/latency` avec l'en-tête `x-probe-token` trois fois.
4. Reporter les résultats ci-dessous, puis **supprimer le projet temporaire**.

| Date | `VERCEL_REGION` | Chaîne CNAME | Reverse DNS des points d'entrée | PING médiane / p90 |
|---|---|---|---|---|
| 06/12/2026, appel 1 | `cdg1` | `global-latency.upstash.io` → `global-euw2.upstash.io` | 3 adresses, `*.eu-west-2.compute.amazonaws.com` (Londres) | 20,8 ms / 22,2 ms |
| 06/12/2026, appel 2 | `cdg1` | idem | idem | 20,2 ms / 21,3 ms |
| 06/12/2026, appel 3 | `cdg1` | idem | idem | 20,4 ms / 21,3 ms |

Mesure faite avec le projet jetable `torii-t109-redis` (créé en `cdg1`, supprimé ensuite), sur la base Upstash de recette, 30 PING par appel, tous en 200.

**Lecture** :
- depuis `cdg1`, le trafic Redis **entre par Londres** (`global-euw2`), puis est relayé vers la base de Francfort, comme depuis le poste local en V-06 § 3.1. Les données restent stockées à Francfort, le transit est en TLS. ADR-009 et legal.md le mentionnaient déjà, avec une mesure locale : la mesure depuis Vercel le confirme.
- environ **20 ms par aller-retour**, stable (p90 à 22 ms au plus). Avec 1 à 3 allers-retours Redis par requête (ADR-022), cela ajoute de 20 à 65 ms environ.

<a id="regions"></a>
## 8. Régions (revue de NFR-RGPD-06)

À confirmer dans chaque console après la mise en place, puis dater :

| Service | Région attendue | Constatée | Date |
|---|---|---|---|
| Vercel `web` (fonctions) | `cdg1` Paris | `cdg1` (réglage du projet) | 06/12/2026 |
| Vercel `api` (fonctions) | `cdg1` Paris | `cdg1` (journaux d'exécution de la recette) | 06/12/2026 |
| Supabase recette | `eu-west-3` Paris | `eu-west-3` (console, porteur du projet) | 06/12/2026 |
| Supabase prod | `eu-west-3` Paris | | |
| Upstash | `eu-central-1` Francfort | Francfort (console, porteur du projet) | 06/12/2026 |
| Sentry | Francfort (T-110) | | |
