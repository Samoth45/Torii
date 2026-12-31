> Copie de « backlog » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

# Backlog — Remake AniList (nom à définir)

> Version 1.2 — 28/11/2026
> Entrées : [[cahier-des-charges]] v1.3, [[specs-techniques]] v1.4, [[decisions-architecture]] (ADR-001 à 028), [[design-front]].
> Usage : une tâche = une session Claude Code = une branche = une pull request. Les tâches d'un même jalon sans dépendance entre elles peuvent être faites dans n'importe quel ordre.
> v1.1 (revue du 28/11) : traçabilité stricte par tâche (D-31), recette stable (D-28), `packages/db` et import du socle dans `apps/jobs` (D-30, D-29), suppression champ par champ (D-05), origine des opérations (D-25), IP derrière le proxy (D-26), tokens `brand-*` (D-27), chemins des specs (D-32), ordre des dépendances corrigé.
> v1.2 (seconde revue du 28/11) : tâche **T-100** (dépôt et copie des docs avant M0) ; grammaire de la ligne « Exigences » et contrôle par tâche actif à partir de T-109 ; chaque identifiant contrôlé a un test **dans la tâche** ; dépendances manquantes ajoutées ; référencement des manga au push (T-506) ; onboarding, IDF manga, rattachement du socle, purge des résumés de manga.

## Conventions

**Format d'une tâche**
- **Objectif** : ce que la tâche livre, en une ou deux phrases.
- **Exigences** : identifiants du [[cahier-des-charges]] couverts, selon la grammaire ci-dessous.
- **Réf.** : ADR et décisions D-xx des specs à lire avant de commencer (dans le repo : `specs/adr/`, `specs/tech/`).
- **CA** : critères d'acceptation de la tâche.
- **Tests** : tests attendus, nommés avec l'identifiant d'exigence (`[SYNC-04] latest score wins`), descriptions en anglais (ADR-028).
- **Dépend de** : tâches à terminer avant.
- **Taille** : S (≤ une demi-journée), M (≤ une journée), L (à découper si possible).

**Grammaire de la ligne « Exigences »** (lue par `pnpm traceability`, specs section 10) :
- `ID` seul (ex. `SYNC-04`) ou `ID (CAn)` : **contrôlé** — la PR ajoute ou modifie au moins un test dont le nom porte cet identifiant ;
- `ID (prép.)` : la tâche prépare l'exigence ; son test arrive dans une tâche ultérieure → non contrôlé ;
- `ID (revue)` : vérifiée en revue → non contrôlé ; l'exigence figure dans `specs/review-requirements.json` ;
- `CTR-*` et « prépare … » (tâches V-xx) : ignorés ;
- aucune autre forme n'est acceptée.

**Branches et flux** : `task/T-xxx-<slug>` (ou `task/V-xx-<slug>`) → PR vers `staging` → PR `staging` → `main` (D-28). La CI déduit la tâche du nom de branche. Pas de contrôle de traçabilité sur `task/V-xx-…`, `dependabot/*`, `staging` et `main`.

**Définition de « terminé »** (toutes les tâches)
1. Les critères d'acceptation sont remplis et les tests attendus existent et passent.
2. La CI est verte : lint, dependency-cruiser, types, tests, et **traçabilité de la tâche** (à partir de T-109 : chaque identifiant contrôlé de la tâche a au moins un test ajouté ou modifié par la PR).
3. Tout nouveau composant d'interface a ses stories (tous ses états) et passe axe.
4. Aucun texte d'interface en dur (FR et EN), aucun secret dans le code.
5. Les specs ou le glossaire du repo sont mis à jour si la tâche a révélé un écart (la tâche le signale dans sa PR).
6. Un test qui ne tourne pas dans `ci.yml` (release réelle, workflow mensuel, test de fumée après déploiement) est déclaré dans `specs/review-requirements.json` avec le workflow qui l'exécute.

**Jalons**
| Jalon | Contenu | Tâches |
|---|---|---|
| M0 | Dépôt et vérifications | T-100, V-01 → V-10 |
| M1 | Socle technique | T-101 → T-113 |
| M2 | Design system en code | T-201 → T-209 |
| M3 | Catalogue | T-301 → T-322, V-11 |
| M4 | Listes et local-first (invité) | T-401 → T-410 |
| M5 | Comptes et synchronisation | T-501 → T-513 |
| M6 | Import / export | T-601 → T-606 |
| M7 | Recommandations | T-701 → T-704 |
| M8 | Statistiques | T-801 → T-802 |
| M9 | Légal et exploitation | T-901 → T-906 |
| M10 | Check-list de lancement public | T-1001 → T-1004 |

**Ordre conseillé** : T-100, puis le reste de M0 → M1 → M2 → M3 → M4 → M5 → M6 → M7 → M8 → M9 → M10, avec trois ajustements dus aux dépendances :
- **T-314** (M3) se fait **après T-406** (début de M4) ;
- **T-601 et T-602** (export, M6) se font **à la fin de M4**, avant M5 : la déconnexion (T-510) et la suppression de compte (T-512) en ont besoin. La partie « compte » de T-602 (`GET /me/export`) se termine après T-503 ;
- M6 (reste), M7 et M8 peuvent démarrer dès la fin de M4 (en mode invité) ; leurs parties « compte » attendent M5.

---

## M0 — Vérifications

Chaque vérification produit une note `docs/verifications/V-xx.md` (constat, sources consultées, date, conséquence) et, si nécessaire, la modification des specs du repo. Aucune ne livre de code de production ; un script jetable est permis. Les données produites (liste de tags, réponses enregistrées) sont rangées dans `docs/verifications/` et déplacées à leur place définitive par la tâche qui les utilise (T-303, T-305). Les vérifications se font sur des branches `task/V-xx-…`, sans contrôle de traçabilité.

### T-100 — Dépôt et copie des documents
- **Objectif** : créer le dépôt GitHub (public) vide de code, avec les documents de référence, pour que les vérifications et Claude Code travaillent dans le dépôt.
- **Exigences** : NFR-MAINT-01 (prép.)
- **Réf.** : D-32 (table de correspondance), specs 6.1.
- **CA** :
  - dépôt créé, branches `main` et `staging` ;
  - **tous les documents du projet** copiés dans `specs/` selon la table de D-32 ; ADR découpés en un fichier par ADR ; specs découpées en un fichier par section ;
  - dossier **`design/`** posé tel qu'exporté du design system (README, `tokens.json`, composants, `SOURCE.md`) ;
  - `docs/verifications/` créé, `specs/review-requirements.json` vide ;
  - README court (but du projet, où lire les specs) ; à partir de ce commit, le dépôt fait foi et les docs du projet Claude sont figés.
- **Tests** : —
- **Dépend de** : —
- **Taille** : S

### V-01 — Schéma réel du socle cedya77
- **Objectif** : relever les champs exacts d'une ligne de la release `latest` (titres, synonymes, type, épisodes, durée et son unité, statut, saison, image et miniature, studios, producteurs, tags, relations, score) et les domaines des CDN d'images.
- **Exigences** : prépare CAT-01, STAT-01, SRC-01 (PO-10).
- **Réf.** : ADR-013, D-29, specs 2.4 et 6.5.
- **CA** : tableau champ du socle → colonne `anime_dataset_entries` ; écarts avec les specs listés ; format des « dead entries » décrit ; **table des motifs d'URL par source** (URL → `source:valeur`, specs 2.4) ; liste des domaines d'images pour la CSP ; volume de la release (lignes, taille) ; **estimation de l'espace occupé en base** (socle + index + pic des tables de travail de D-29) par rapport aux 500 Mo de l'offre gratuite.
- **Tests** : —
- **Dépend de** : T-100
- **Taille** : S

### V-02 — Tags adultes du socle et de MangaDex
- **Objectif** : établir la liste des tags du socle à classer `pornographic` et `erotica`, et la correspondance avec la classification MAL (via Jikan) ; vérifier le comportement de `contentRating` de MangaDex (valeur par défaut, valeurs possibles).
- **Exigences** : prépare SRC-05, DISC-07.
- **Réf.** : ADR-018, specs 2.4 (`tag_classifications`).
- **CA** : liste versionnée `docs/verifications/V-02-adult-tags.json` (déplacée dans `apps/jobs/data/` par T-303) ; nombre d'œuvres exclues et marquées sur la release actuelle ; 20 cas limites examinés à la main et documentés.
- **Tests** : —
- **Dépend de** : V-01
- **Taille** : S

### V-03 — Licences et couverture du mapping anime → TMDB
- **Objectif** : vérifier la licence de Fribb/anime-lists et d'athanasso/anime-offline-database, et mesurer le taux de correspondance vers TMDB sur un échantillon.
- **Exigences** : prépare DISPO-01, LANG-03 (PO-11).
- **Réf.** : ADR-017.
- **CA** : licence de chaque source et compatibilité avec notre usage ; taux de correspondance sur 200 anime populaires et 200 au hasard ; source retenue (ou repli par recherche TMDB seul).
- **Tests** : —
- **Dépend de** : V-01
- **Taille** : S

### V-04 — Drizzle avec le pooler Supabase
- **Objectif** : valider la connexion de Drizzle 0.45 (postgres.js) au pooler Supavisor en mode transaction (`prepare: false`) et en mode session, depuis Vercel et depuis GitHub Actions (IPv4).
- **Exigences** : prépare NFR-PERF-02.
- **Réf.** : ADR-005, ADR-012, specs 2.10.
- **CA** : URLs de connexion à utiliser par contexte ; `set_config('app.user_id', …, true)` vérifié dans une transaction via le pooler ; migration appliquée depuis GitHub Actions ; latence mesurée d'une requête simple depuis `cdg1`.
- **Tests** : —
- **Dépend de** : —
- **Taille** : S

### V-05 — Sentry sans cookie ni identifiant persistant
- **Objectif** : vérifier qu'une configuration du SDK Sentry navigateur ne dépose aucun cookie ni stockage local et n'envoie aucune donnée personnelle.
- **Exigences** : prépare NFR-RGPD-07, NFR-RGPD-08 (H-09).
- **Réf.** : ADR-024, specs 7.6.
- **CA** : configuration exacte notée ; inspection du stockage du navigateur et des requêtes envoyées après une erreur provoquée ; région UE confirmée ; DPA relevé.
- **Tests** : —
- **Dépend de** : —
- **Taille** : S

### V-06 — Région Paris chez Upstash
- **Objectif** : vérifier la disponibilité d'une base Upstash à Paris ; sinon Francfort. *(Corrigé après V-06 : création directe sur upstash.com, pas via la Vercel Marketplace, D-44.)*
- **Résultat (01/12)** : Paris indisponible ; **Francfort** retenu ; Vercel et Supabase restent à Paris (D-01, ADR-022 amendé). Voir `docs/verifications/V-06.md`.
- **Exigences** : prépare NFR-RGPD-06.
- **Réf.** : ADR-009, ADR-022, D-01.
- **CA** : région choisie et notée ; DPA relevé ; quota gratuit actuel relevé ; estimation du nombre de commandes par utilisateur actif et par mois (push, cache, limitations).
- **Tests** : —
- **Dépend de** : —
- **Taille** : S

### V-07 — MangaDex : tri, limites et liens
- **Objectif** : vérifier que l'API MangaDex permet de trier par note et par nombre de follows, relever les limites de débit en vigueur, la forme du champ `links` et l'URL des couvertures.
- **Résultat (02/12)** : tris par note (bayésienne) et par follows vérifiés ; DISC-05 maintenu (R-05 écarté). Hotlinking confirmé (image de remplacement avec un `Referer` tiers) : **couvertures MangaDex par une route relais signée du front** (ADR-018 amendé, D-45). Écarts E-41 à E-49 acceptés et reportés. Voir `docs/verifications/V-07.md`.
- **Note (V-02, 29/11)** :
  - déjà établi par V-02 : limite d'environ 5 req/s par IP, `User-Agent` obligatoire, valeurs et défaut de `contentRating` (PO-13 vérifié, D-40). Inutile de le refaire ;
  - **nouveau point à trancher** : la page « Limitations » dit « We will serve the wrong response for any image hotlinked from our domains; you MUST proxy ». Cela contredit le chargement direct des couvertures d'ADR-018 (PO-08). Il faut vérifier le comportement réel : requête d'une URL de couverture avec un en-tête `Referer` tiers, puis sans, en comparant les en-têtes et la taille de la réponse, sans ouvrir l'image. Ensuite, décider entre chargement direct et proxy d'images. En cas de proxy : route ou CDN, quota Vercel, CSP `img-src` (7.6), destinataires RGPD, durée de cache. La décision va dans ADR-018 et doit être prise avant T-305.
- **Exigences** : prépare DISC-05, DISC-06, DISPO-03, IO-04 (PO-03, PO-08, PO-13).
- **Réf.** : ADR-017, ADR-018, specs 4.4.
- **CA** : paramètres de requête exacts pour les classements ; limites relevées ; décision sur DISC-05 (maintenu ou R-05) ; **décision sur les images MangaDex** (chargement direct ou proxy, ADR-018 amendé) ; exemples de réponses enregistrés dans `docs/verifications/fixtures/mangadex/` (déplacés par T-305), dont **une réponse `pornographic` de `GET /manga/{id}`** pour le test de D-40.
- **Tests** : —
- **Dépend de** : —
- **Taille** : S

### V-08 — Jikan : choix de l'instance, limites et conditions
- **Objectif** : **choisir l'instance** qui remplace l'API publique Jikan, arrêtée le 01/10/2026 (jikan-me/jikan-rest#613, V-02). Relever ses limites de débit et ses conditions d'usage, et la disponibilité des titres français, des relations typées et de la classification.
- **Résultat (03/12)** : **Tenrai API** retenue (ADR-029), seule au schéma Jikan v4 complet, titre français compris ; pas d'instance de secours (repli d'ADR-014) ; `JIKAN_BASE_URL=https://api.tenrai.org/v1`, jeton sortant 2 req/s, pause sur 429 ; cache 7 j / 30 j inchangé ; crédit « MyAnimeList, via Tenrai API ». Jikan-Edge, auto-hébergement et API MAL v2 écartés. Écarts E-50 à E-56 acceptés et reportés. Voir `docs/verifications/V-08.md`.
- **Note (V-02, 29/11)** : candidats relevés, sans recommandation pour le produit.
  - **Tenrai API** (`api.tenrai.org/v1`, spec OpenAPI v1.0.46) : schéma Jikan v4 en snake_case. Limites sans clé : 4 req/s et 120 req/min. Conditions (04/07/2026) : usage commercial, cache et stockage permis, aucun engagement de disponibilité. Certains endpoints exigent une clé serveur réservée aux mécènes Patreon (`/anime/ids`). Utilisé par V-02 sans incident : 337 appels.
  - **Jikan-Edge** (`jikan.lucashdo.com`, MIT) : même surface fonctionnelle que Jikan v4, mais réponses en camelCase sous `{ data, meta }`, donc **pas le même schéma**. Lit MAL à la demande (cache de 6 h, copie périmée servie en cas de panne). Limites : 30 req/10 s et 60 req/min. Auto-hébergeable sur Cloudflare Workers (l'offre gratuite limite le CPU à 10 ms par requête, insuffisant pour les routes lourdes d'après leur documentation).
  - **`jikan-rest` auto-hébergé** : le mainteneur annonce une version plus facile à auto-héberger. Coût et exploitation à évaluer (hébergement, Redis, relecture de MAL).
  - Pour chaque candidat : conformité du schéma aux fixtures de T-307, attribution exigée, pérennité, et comportement en cas de panne (R-10).
- **Exigences** : prépare CAT-04, CAT-07, LANG-02, SRC-04 (PO-17).
- **Réf.** : ADR-014 (amendement V-02), specs 4.4, 6.3.
- **CA** : instance choisie et justifiée dans un **nouvel ADR**, ADR-014 et ADR-015 mis à jour ; `JIKAN_BASE_URL` et limites sortantes fixées (4.4, 9.2) ; conditions notées ; exemples de réponses enregistrés dans `docs/verifications/fixtures/jikan/` (déplacés par T-307) ; mention d'attribution exigée (LEG-04, CTR-LIC-04).
- **Tests** : —
- **Dépend de** : —
- **Taille** : S

### V-09 — Conditions TMDB et Discord
- **Objectif** : relire les conditions de l'API TMDB (attribution, cache, usage non commercial) et les conditions développeur de Discord (stockage des données reçues avec `identify`, URLs de redirection autorisées).
- **Exigences** : prépare DISPO-01, ACC-03, LEG-04 (PO-12, PO-15).
- **Réf.** : ADR-007, ADR-015, D-28.
- **Note (V-03, 29/11)** :
  - déjà relevé : cache de 6 mois au plus (API ToU 1.C), logo et mention obligatoires (§ 3), usage non commercial gratuit, attribution JustWatch ;
  - reste à trancher : un identifiant TMDB nu est-il du « TMDB Content » soumis aux 6 mois ? Quelle mention retenir (API ToU ou FAQ) ? (V-03 § 2.4, § 9.2).
- **CA** : obligations relevées (texte d'attribution, logo, durée de cache) ; incompatibilités éventuelles signalées.
- **Résultat (04/12)** : TMDB — limite de 6 mois appliquée aux identifiants et numéros de saison tirés de l'API (`tmdb_fetched_at`, revalidation à 5 mois, purge à 6 mois ; Wikidata, Anime-Lists et saisies manuelles hors limite) ; mention des API Terms of Use, en anglais, sur la page Sources ; JustWatch en texte ; pas de publicité ni de fonction payante, dons après accord écrit de TMDB. Discord (Developer Terms et Policy du 08/07/2024) — identifiant et pseudo gardés tant que le compte existe, pseudo recopié à chaque connexion, politique de confidentialité liée dans le portail de chaque appli, retrait de l'autorisation sans effet ; URLs à joker refusées, `http://localhost` accepté ; confirmation « 18 ans ou plus » pour le contenu érotique. Écarts E-57 à E-67 acceptés et reportés. Voir `docs/verifications/V-09.md`.
- **Tests** : —
- **Dépend de** : —
- **Taille** : S

### V-10 — Compatibilité des outils (TypeScript 7, Storybook, Vitest)
- **Objectif** : vérifier que TypeScript 7 fonctionne avec typescript-eslint, la CLI NestJS 12, Next.js 16 et Storybook 10.6, et que Storybook 10.6 fonctionne avec Vitest 5 (`@storybook/addon-vitest`).
- **Exigences** : prépare NFR-MAINT-06.
- **Réf.** : specs 0.1.
- **CA** : versions retenues pour tout le repo (TypeScript 7 ou 6) ; versions relevées sur le registre avec `npm view <paquet> dist-tags` (attention aux lignes stables publiées sous un autre tag que `latest`, ex. pnpm 12) pour chaque outil de la section 0.1 ; mise à jour de la section 0.1 des specs.
- **Tests** : —
- **Dépend de** : —
- **Taille** : S

---

## M1 — Socle technique

### T-101 — Initialisation du monorepo
- **Objectif** : créer le monorepo pnpm + Turborepo avec `apps/web`, `apps/api`, `apps/jobs`, `packages/shared`, `packages/domain`, `packages/db`, `packages/ui`, `packages/config`, et la configuration partagée (TypeScript, ESLint, Prettier, Vitest).
- **Exigences** : NFR-MAINT-01 (prép.)
- **Réf.** : ADR-001, ADR-028, D-30, D-32, D-46, specs 0.1, 6.1.
- **CA** :
  - `pnpm install`, `pnpm build`, `pnpm lint`, `pnpm test` fonctionnent à la racine ; `engines.node: "26.x"` ; versions vérifiées sur le registre et épinglées ;
  - dev container `.devcontainer/` (D-46) ; les commandes ci-dessus passent **dans le conteneur** ;
  - fichiers d'instructions mis en place selon [[claude-md]] (CLAUDE.md racine et par zone, `.claude/rules/`, skills `start-task`, `new-ui-component`, `new-migration`) ; chargement conditionnel des règles vérifié avec `/memory` (une règle `paths` doit apparaître seulement après lecture d'un fichier correspondant) ;
  - commande `pnpm check` (lint + règles de dépendances + types + tests unitaires + traçabilité) ;
  - **`.gitattributes`** à la racine : `* text=auto eol=lf`, et binaires déclarés (`*.png`, `*.jpg`, `*.webp`, `*.ico`, `*.woff2`, `*.zst` en `binary`). Cela donne des fins de ligne LF partout, y compris sur un poste Windows, et les scripts `.sh` restent exécutables par bash. Prettier est réglé sur `endOfLine: "lf"`. Les fichiers déjà commités sont renormalisés (`git add --renormalize .`) dans un commit séparé, et `git status` est propre après un nouveau clone sous Windows.
- **Tests** : un test trivial par package, exécuté par `turbo test`.
- **Dépend de** : T-100, V-10
- **Taille** : M

### T-102 — Règles de dépendances
- **Objectif** : configurer dependency-cruiser avec les règles de la section 6.2 des specs et l'exécuter en lint.
- **Exigences** : NFR-MAINT-04
- **Réf.** : ADR-027, D-12, D-30, specs 6.2.
- **CA** : chaque règle a un cas d'échec démontré (fichier de test qui viole la règle, exclu du build), dont « `apps/jobs` importe `apps/api` » ; `pnpm lint` échoue en cas de violation.
- **Tests** : `[NFR-MAINT-04] domain cannot import infrastructure` ; `[NFR-MAINT-04] jobs cannot import the api app` (script qui lance dependency-cruiser sur les fixtures de violation et vérifie l'échec).
- **Dépend de** : T-101
- **Taille** : S

### T-103 — packages/shared : Result, codes d'erreur, schémas de base
- **Objectif** : livrer le type `Result`, la liste des codes d'erreur (4.2) avec leur statut HTTP, et les schémas Zod de base (statut, note, progression, dates, commentaire, préférences, opérations de sync avec leur `origin`).
- **Exigences** : NFR-MAINT-05, NFR-I18N-04, LIST-02, LIST-04, LIST-05, LIST-09
- **Réf.** : ADR-027, D-11, D-25, specs 3.2, 4.2, 5.1.
- **CA** : schémas exportés et typés ; un code par ligne du tableau 4.2 ; test qui échoue si un code est supprimé ou change de statut HTTP (instantané).
- **CA (types)** : définit aussi en Zod les types cités par les specs sans définition (specs 3.2), avec `ServerEntry` de même forme que `LocalEntry` (`fieldUpdatedAt`, `deletedAt`) plus `version`. `LocalImport`, `ImportItem`, `AnimeDetails` et `MangaDetails` sont reportés à T-606, T-304 et T-306 (aucun champ dans les specs).
- **Tests** : `[LIST-04] score must be an integer between 1 and 10` ; `[LIST-05] finished date before started date is rejected` ; `[LIST-09] comment longer than 2000 characters is rejected` ; `[LIST-02] unknown status is rejected` ; `[NFR-MAINT-05] error codes are stable` ; `[NFR-I18N-04] error code definitions carry no message text`.
- **Dépend de** : T-101
- **Taille** : S

### T-104 — Squelette de l'API NestJS
- **Objectif** : créer l'app NestJS 12 avec validation des variables d'environnement, filtre d'erreurs global, `resultToHttp`, intercepteur `NoBodyLogging` et endpoint `/health` (le déploiement Vercel se fait en T-109).
- **Exigences** : NFR-OPS-01, NFR-I18N-04
- **Réf.** : ADR-003, ADR-024, ADR-027, specs 4.1, 6.3, 9.2.
- **CA** : l'API refuse de démarrer si une variable manque ; une exception inattendue renvoie `500 INTERNAL_ERROR` sans détail ; `/health` renvoie l'état de Postgres et Redis ; aucune réponse ne contient de texte en langue naturelle.
- **Tests** : `[NFR-I18N-04] errors expose a code and no message` ; `[NFR-OPS-01] health reports database and cache status` (intégration).
- **Dépend de** : T-103, T-105, T-106
- **Taille** : M

### T-105 — Environnement local et conteneurs de test
- **Objectif** : `docker-compose.yml` (Postgres 17 `supabase/postgres`, Redis, `serverless-redis-http`) et helpers Testcontainers réutilisables par tous les tests d'intégration.
- **Exigences** : NFR-MAINT-02 (prép.)
- **Réf.** : ADR-025, D-23, D-46, specs 6.1.
- **CA** : `docker compose up` démarre l'environnement ; un helper fournit une base migrée et un Redis vides par suite de tests ; documentation dans le README ; s'exécute dans le dev container (D-46) : feature `docker-outside-of-docker` (Docker de l'hôte), `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`, `host.docker.internal` ouvert dans le pare-feu ; les montages de `docker-compose.yml` restent dans le dépôt (monté au même chemin que sur l'hôte).
- **Tests** : test d'intégration qui démarre les conteneurs, exécute une requête et une commande Redis.
- **Dépend de** : T-101
- **Taille** : S

### T-106 — packages/db : Drizzle, schéma `app`, rôles et port Transaction
- **Objectif** : dans `packages/db`, configurer Drizzle et drizzle-kit ; première migration : schéma `app`, extensions, fonctions `normalize` et `current_app_user`, rôles `app_api`, `app_jobs`, `app_import` ; fabrique de clients et adapter du port `Transaction` qui pose `app.user_id`, sans dépendance à NestJS.
- **Exigences** : NFR-SEC-02, NFR-RGPD-06 (revue)
- **Réf.** : ADR-005, ADR-006, ADR-012, D-20, D-30, D-42, specs 2.1–2.3, 2.9, 2.10, V-04 (§ 7 pour les URLs et options, `scripts/V-04/06-set-config-leak.mjs` pour le test de fuite).
- **CA** : migrations (`packages/db/drizzle/`) appliquées en local, en CI et sur la recette ; suivi des migrations dans `drizzle.__drizzle_migrations` (pas dans `app`) ; options du client conformes à 2.10 (`prepare: false`, `max_pipeline: 1`, `max: 5`, `query_timeout`, `ssl: 'require'`) ; aucun droit pour `anon` / `authenticated` sur `public`, `app` et `drizzle` ; `current_app_user()` renvoie l'utilisateur posé dans la transaction et `null` hors transaction ; connexion de `app_api.<project-ref>` par le pooler de recette vérifiée (non couverte par V-04, qui a utilisé `postgres`) ; `packages/db` utilisable depuis l'API et depuis `apps/jobs`.
- **CA (report de T-105)** : `startTestDatabase()` (`@torii/db/testing`) applique les migrations par défaut, pour fournir une base migrée à chaque suite de tests (T-105 ne fournit qu'une base vide, faute de migrations).
- **Tests** : `[NFR-SEC-02] app_api cannot read rows of another user` (posé ici sur une table de test, généralisé en T-501) ; test du port Transaction (rollback sur exception) ; plus de `max` requêtes concurrentes hors transaction aboutissent toutes (E-24 de V-04) ; aller-retour des types avec Drizzle 0.45 et postgres.js 4 (`timestamptz`, `date`, `jsonb`, tableaux).
- **Dépend de** : T-105, V-04
- **Taille** : M

### T-107 — Squelette du front et proxy Next.js
- **Objectif** : créer l'app Next.js 16 avec `proxy.ts` qui réécrit `/api/*` vers l'API en ajoutant `x-proxy-secret` et `x-client-ip`, le `ProxySecretGuard` côté API, et la route relais des couvertures MangaDex (7.6, D-45).
- **Exigences** : NFR-SEC-07, NFR-SEC-03, NFR-SEC-06, NFR-RGPD-01, CAT-03
- **Réf.** : ADR-002, ADR-004, ADR-018, D-02, D-24, D-26, D-45, specs 7.1, 7.6, V-07.
- **CA** : route relais `/img/md/{sig}/{mangaId}/{fileName}.{256|512}.jpg` hors du matcher de `proxy.ts` (7.6) : chemin et signature HMAC vérifiés, sinon 404 ; aucun en-tête du visiteur transmis à MangaDex ; image de remplacement de MangaDex rejetée en `502` `no-store` ; cache CDN ; l'IP du visiteur est lue avec `ipAddress()` de `@vercel/functions` ; une requête passée par le front atteint l'API avec cette IP ; une requête directe à l'API sans secret reçoit `403 ORIGIN_REJECTED` ; un `x-client-ip` envoyé sans secret valide est ignoré ; `/api/internal/*` accepte seulement `Bearer CRON_SECRET`.
- **Tests** : `[NFR-RGPD-01] cover proxy forwards no visitor header to MangaDex` ; `[NFR-SEC-06] cover proxy rejects unsigned or malformed paths` ; `[CAT-03] cover proxy turns MangaDex placeholder into an error` ; `[NFR-SEC-07] direct API call without proxy secret is rejected` ; `[NFR-SEC-07] internal routes require the cron secret` ; `[NFR-SEC-03] client ip is trusted only with the proxy secret`.
- **Dépend de** : T-104
- **Taille** : S

### T-108 — Traçabilité des exigences
- **Objectif** : script `pnpm requirements` (extraction des exigences MVP de `specs/requirements.md`) et `pnpm traceability` (contrôle par tâche + matrice globale), selon la section 10 des specs.
- **Exigences** : NFR-MAINT-01
- **Réf.** : ADR-026, D-31, specs 10.
- **CA** :
  - `requirements.json` contient toutes les exigences marquées MVP ;
  - `pnpm traceability` déduit la tâche du nom de branche `task/T-xxx-…`, lit sa ligne « Exigences » selon la grammaire (un format inconnu fait échouer le script) et **échoue** si un identifiant contrôlé n'a pas au moins un test **ajouté ou modifié par la PR** (diff) et qui passe ;
  - branches non contrôlées : `task/V-xx-…`, `dependabot/*`, `staging`, `main` ; toute autre branche échoue ;
  - `review-requirements.json` accepte les exigences vérifiées en revue et les tests exécutés hors de `ci.yml` (avec le workflow concerné) ;
  - le contrôle par tâche devient bloquant quand la CI existe (T-109) ;
  - la matrice globale est publiée en artefact CI ; en avertissement jusqu'à M10, bloquante avec `--strict` (activé par T-1003) ;
  - convention exigence ou décision (specs 10, T-106) : les étiquettes `[D-xx]` et `[ADR-xxx]` des noms de tests sont reconnues et ignorées. Elles ne couvrent aucune exigence, ni dans le contrôle par tâche ni dans la matrice globale, et ne font pas échouer le script.
- **Tests** : `[NFR-MAINT-01] task check fails when a task requirement has no new test` ; `[NFR-MAINT-01] decision tags do not cover a requirement` ; `[NFR-MAINT-01] requirements line with an unknown form fails` ; `[NFR-MAINT-01] global matrix lists uncovered requirements` (sur des fixtures).
- **Dépend de** : T-101
- **Taille** : M

### T-109 — CI/CD et environnements Vercel
- **Objectif** : workflows `ci.yml`, `deploy-staging.yml` et `deploy.yml` ; deux projets Vercel (`web`, `api`) en `cdg1` ; recette stable sur la branche `staging` (projet Supabase de recette, domaines fixes, application Discord de test) ; aperçus du front par PR.
- **Exigences** : NFR-RGPD-06 (revue), NFR-MAINT-02, NFR-SEC-03
- **Réf.** : ADR-008, ADR-009, ADR-022, ADR-025, D-01, D-26, D-28, D-42, D-44, specs 8.1, 8.3, 8.4, 8.6, 9.
- **CA** :
  - flux `task/*` → `staging` → `main` ; une PR déclenche lint, types, tests, build, traçabilité de la tâche et un aperçu du **front seul**, branché sur l'API de recette, avec `AUTH_ENABLED=false` ;
  - déploiement Vercel des deux projets en `cdg1` (déplacé depuis T-104) ;
  - un push sur `staging` applique les migrations de recette puis déploie l'API puis le front sur les domaines fixes de recette ; le proxy de recette passe la protection des déploiements Vercel avec le jeton d'automatisation ;
  - un merge sur `main` applique les migrations de prod puis déploie l'API puis le front ;
  - `SOURCES_MODE=fixtures` forcé en CI ; Dependabot, CodeQL et détection de secrets activés ;
  - les tests d'intégration (`pnpm test:integration`, Testcontainers) s'exécutent dans `ci.yml` sur une base migrée par `startTestDatabase()` (report de T-106 : « migrations appliquées en CI ») ;
  - migrations appliquées par le **pooler en mode session (port 5432)** (specs 8.4, modèle : annexe A de V-04) ; « Enforce SSL » activé sur les projets Supabase de recette et de prod (D-42) ;
  - base Upstash réglée selon 8.6 : Francfort, éviction activée, variables posées à la main dans les deux projets Vercel ; **latence Redis et point d'entrée `global-latency.upstash.io` mesurés depuis une fonction `cdg1`** et notés dans `docs/` (V-06 § 3.1) ;
  - appli Discord de test créée par le porteur du projet : deux URLs de redirection (localhost et recette, 9.2), nom et description exacts, identifiants posés à la main dans le projet `api` de Vercel (V-09 § 4.2, § 4.4). La connexion en recette est vérifiée par T-502, l'URL de la politique de confidentialité est saisie par T-901 (revue du 05/12/2026) ;
  - route de diagnostic de l'IP pour le test de fumée de NFR-SEC-03, absente en prod (D-47).
- **Tests** : `[NFR-MAINT-02] CI refuses to run without fixtures mode` (job qui échoue si `SOURCES_MODE` n'est pas `fixtures`) ; `[D-47]` route de diagnostic absente en prod même avec un jeton valide (intégration) ; test de fumée après `deploy-staging` : `/api/health` via le domaine de recette, et `[NFR-SEC-03] staging sees the real visitor ip and ignores a forged header` (déclaré dans `review-requirements.json`, exécuté par `deploy-staging.yml`). Si l'IP n'est pas la bonne, appliquer le repli de D-26 (`x-real-ip`).
- **Dépend de** : T-102, T-106, T-107, T-108
- **Taille** : M

### T-110 — Sentry front et API
- **Objectif** : intégrer Sentry (région UE) avec nettoyage des données personnelles, et la table `server_errors`.
- **Exigences** : NFR-RGPD-07, NFR-RGPD-08, NFR-RES-04
- **Réf.** : ADR-024, D-43, specs 2.7, 7.6, 8.5, V-05 (§ 3 pour la configuration, `scripts/V-05/inspect.mjs` et `stored.mjs` pour les contrôles).
- **CA** : configuration conforme à 7.6 (`dataCollection`, intégrations retirées dont `BrowserTracing` et `BrowserSession`, pas de tunnel) ; réglages de l'organisation Sentry de 8.5 posés ; un événement de test, **relu via l'API Sentry**, ne contient ni IP, ni `user.geo`, ni cookie, ni corps, ni URL réelle, ni user agent ; aucune écriture dans le stockage du navigateur ; source maps envoyées au build et non servies publiquement.
- **Tests** : `[NFR-RGPD-08] error reports contain no personal data` (test unitaire du `beforeSend`) ; `[NFR-RGPD-07] browser storage stays empty after an error` (Playwright) ; `[NFR-RES-04] source errors are recorded without personal data`.
- **Dépend de** : T-104, T-106, T-107, V-05
- **Taille** : S

### T-111 — Internationalisation
- **Objectif** : next-intl sans préfixe d'URL, fichiers `messages/fr.json` et `en.json`, langue initiale déduite du navigateur, cookie `locale`, traduction des codes d'erreur, formatage des dates et nombres.
- **Exigences** : LANG-01, NFR-I18N-01, NFR-I18N-02, NFR-I18N-03, PREF-03
- **Réf.** : D-13, specs 4.2, 7.1.
- **CA** : toutes les chaînes viennent des fichiers de messages ; un script échoue si une clé manque dans une langue ; une URL donne la même page dans les deux langues.
- **Tests** : `[LANG-01] interface switches between French and English` ; `[NFR-I18N-01] every message key exists in both languages` ; `[NFR-I18N-02] dates are formatted per locale` ; `[NFR-I18N-03] URLs do not depend on the locale` ; `[PREF-03] chosen language persists across visits`.
- **Dépend de** : T-107
- **Taille** : M

### T-112 — En-têtes de sécurité et CSRF
- **Objectif** : CSP stricte, en-têtes de sécurité, `CsrfGuard` (en-tête `x-requested-with` + vérification d'`Origin`).
- **Exigences** : NFR-SEC-06
- **Réf.** : D-43, specs 4.1, 7.6.
- **CA** : une requête d'écriture sans l'en-tête ou depuis une autre origine reçoit `403 ORIGIN_REJECTED` ; la CSP autorise uniquement `'self'` (couvertures MangaDex comprises, D-45) et les CDN d'images listés en specs 7.6 (relevés par V-01), sans `uploads.mangadex.org`, et, en `connect-src`, `'self'` et le domaine d'ingestion Sentry du DSN (D-43).
- **Tests** : `[NFR-SEC-06] cross-origin write is rejected` ; `[NFR-SEC-06] security headers are present`.
- **Dépend de** : T-107, V-01
- **Taille** : S

### T-113 — Cache Redis et limitation de débit
- **Objectif** : port `SourceCache` (frais / servable, verrou anti-ruée), guard de limitation entrante (IP via `x-client-ip`), port `OutboundTokens` (jetons sortants par source), mode dégradé si Redis est indisponible.
- **Exigences** : NFR-SEC-03, SRC-06, NFR-RES-01, NFR-RES-02
- **Réf.** : ADR-009, ADR-015, ADR-017, D-18, D-26, D-44, specs 4.4, 4.5.
- **CA** : limites du tableau 4.4 configurables ; limitation entrante en fenêtre glissante avec `analytics: false`, jeton sortant en fenêtre fixe, lecture des clés d'une réponse en un `MGET`, verrou libéré par son TTL (D-44) ; **pas de limitation sur le pull** ; IP hachée ; deux visiteurs d'IP différentes ont des quotas séparés ; Redis coupé → l'API répond sans limitation et sans cache ; un élément périmé mais servable est renvoyé quand la source échoue.
- **Tests** : `[NFR-SEC-03] push is rate limited per user` ; `[NFR-SEC-03] guests with different ips have separate limits` ; `[SRC-06] outbound calls never exceed the source limit` ; `[NFR-RES-02] stale cache is served when the source fails` ; `[NFR-RES-01] API keeps working when Redis is down`.
- **Dépend de** : T-104, T-105, T-107, V-06
- **Taille** : M

---

## M2 — Design system en code

Avant toute tâche de ce jalon : lire le README du design system ([[design-front]]). Les tokens `status-repeating` (D-19) et `brand-*` (D-27) y sont déjà appliqués.

### T-201 — packages/ui : Tailwind, shadcn et tokens
- **Objectif** : initialiser Tailwind CSS 4 et shadcn/ui dans `packages/ui` ; copier `design/tokens.json` en `packages/ui/tokens/tokens.json` et `design/README.md` en `packages/ui/README.md` ; script `pnpm tokens` qui génère `tokens.css` (deux thèmes, alias résolus) et la correspondance avec les variables shadcn.
- **Exigences** : UI-02, NFR-A11Y-02
- **Réf.** : D-27, specs 7.4, [[design-front]].
- **CA** : `tokens.css` régénéré à l'identique depuis `tokens.json` ; utilitaires `bg-surface-2`, `bg-brand`, `text-brand-text`, `text-status-completed`, `text-h1`… disponibles ; la variable `--accent` reste celle de shadcn ; le script **échoue** si un token entre en collision avec une variable shadcn non mappée ; règle de lint qui interdit les couleurs et arrondis par défaut et les valeurs arbitraires.
- **Tests** : `[UI-02] generated tokens match the design system file` ; `[UI-02] token generation fails on a shadcn name collision` ; `[NFR-A11Y-02] text tokens meet 4.5:1 contrast in both themes` (calcul sur les paires déclarées).
- **Dépend de** : T-101
- **Taille** : M

### T-202 — Storybook
- **Objectif** : Storybook 11 dans `packages/ui` (addons a11y et themes, viewport 360 px par défaut), tests des stories via Vitest et axe en CI.
- **Exigences** : NFR-MAINT-06, NFR-A11Y-04
- **Réf.** : ADR-026, specs 7.5, V-10.
- **CA** : `pnpm storybook` et `pnpm test-storybook` fonctionnent ; une violation axe fait échouer la CI ; Storybook statique publié en artefact.
- **Tests** : `[NFR-MAINT-06] every component has stories` (script qui vérifie qu'un `*.stories.tsx` accompagne chaque composant exporté) ; `[NFR-A11Y-04] stories pass axe checks`.
- **Dépend de** : T-201, T-109
- **Taille** : M

### T-203 — Thème sombre par défaut et bascule
- **Objectif** : `data-theme` posé au rendu serveur depuis le cookie `theme` ; `ThemeToggle` ; sombre par défaut sans suivre le système.
- **Exigences** : UI-01, PREF-04
- **Réf.** : D-14, specs 7.1.
- **CA** : première visite → sombre, même avec un système en clair ; le choix persiste sans flash au rechargement.
- **Tests** : `[UI-01] dark theme is the default regardless of system preference` ; `[UI-01] chosen theme persists without flash` (Playwright) ; `[PREF-04] theme toggle switches themes` (story).
- **Dépend de** : T-201, T-107
- **Taille** : S

### T-204 — Primitives shadcn restylées
- **Objectif** : copier et restyler les primitives listées en 7.2 (Button, Input, Select, Dialog, Sheet, Toast…) avec les tokens. Chart est reporté à T-802 (décision du 07/12/2026).
- **Exigences** : NFR-A11Y-01, NFR-A11Y-03
- **Réf.** : specs 7.2, design system (Button).
- **CA** : focus visible (`focus-ring`) sur toutes les primitives interactives ; cibles tactiles ≥ 40 px sur mobile ; stories de tous les états.
- **Tests** : `[NFR-A11Y-01] interactive primitives have a visible focus ring` ; `[NFR-A11Y-03] primitives expose accessible names and roles` ; stories avec `play` (clavier).
- **Dépend de** : T-202
- **Taille** : M

### T-205 — StatusBadge et SyncIndicator
- **Objectif** : composants métier du design system pour les six statuts et les quatre états de synchronisation.
- **Exigences** : UI-02, LIST-02, SYNC-02
- **Réf.** : D-19, design system (StatusBadge, SyncIndicator).
- **CA** : chaque statut a pastille + libellé traduit selon le type de média (« En revisionnage » pour l'anime, « En relecture » pour le manga ; « Rewatching » / « Rereading ») ; pour ce statut, l'icône `repeat` **remplace** la pastille ; le statut n'est jamais transmis par la couleur seule (nom accessible).
- **Tests** : `[UI-02] status is conveyed by label not only color` ; `[LIST-02] six statuses are rendered with their labels` ; `[SYNC-02] sync indicator renders the four states`.
- **Dépend de** : T-204, T-111
- **Taille** : S

### T-206 — Composants d'œuvre
- **Objectif** : `WorkTitle`, `CoverImage`, `WorkCard`, `WorkRow`, `WorkGrid`.
- **Exigences** : LANG-02, CAT-03, UI-05, UI-08
- **Réf.** : ADR-014, specs 7.2, design system (WorkCard, WorkRow).
- **CA** : règles de LANG-02 appliquées par `WorkTitle` ; repli neutre si l'image manque ou échoue ; grille auto-fill avec `cover-min` ; deux lignes max avec ellipse.
- **Tests** : `[LANG-02] English title is shown when no French title exists` ; `[LANG-02] default title is hidden when identical` ; `[CAT-03] missing cover shows the neutral fallback` ; `[UI-05] grid adds columns as width grows` ; `[UI-08] work row renders the compact layout` (story).
- **Dépend de** : T-205
- **Taille** : M

### T-207 — Navigation et recherche globale
- **Objectif** : `TopBar`, `BottomTabBar`, `SearchField` (raccourci `/`), `Footer`.
- **Exigences** : UI-03, UI-04, LEG-05
- **Réf.** : design system (TopBar, BottomTabBar), specs 7.1.
- **CA** : barre du haut au-dessus de `breakpoint-md`, onglets en bas en dessous ; `/` donne le focus à la recherche sauf pendant une saisie ; liens légaux dans le pied de page (ou le menu du compte sur mobile).
- **Tests** : `[UI-03] bottom tab bar is shown on mobile widths` ; `[UI-04] slash focuses search except while typing` ; `[LEG-05] legal links are reachable from every page`.
- **Dépend de** : T-205, T-111
- **Taille** : M

### T-208 — États d'écran
- **Objectif** : `EmptyState`, `ErrorState`, `OfflineState`, squelettes d'écran.
- **Exigences** : UI-11
- **Réf.** : specs 7.3.
- **CA** : chaque composant accepte titre, texte, action ; textes traduits ; stories pour chacun.
- **Tests** : `[UI-11] state components render title and action` (stories).
- **Dépend de** : T-204
- **Taille** : S

### T-209 — Gabarit de l'application
- **Objectif** : `app/layout.tsx` responsive (mobile d'abord, `content-max`, marges du design system), police Inter auto-hébergée, fournisseurs (i18n, TanStack Query).
- **Exigences** : UI-05, UI-10, NFR-RGPD-09
- **Réf.** : specs 7.1, 7.6.
- **CA** : aucune requête vers un service de polices au runtime ; aucun défilement horizontal à 360 px ; contenu pleine largeur jusqu'à 2 000 px.
- **Tests** : `[NFR-RGPD-09] no request is made to a font service` (Playwright, réseau) ; `[UI-10] no horizontal scroll at 360px` ; `[UI-05] content spans the full width up to 2000px`.
- **Dépend de** : T-203, T-207
- **Taille** : S

---

## M3 — Catalogue

### T-301 — Tables du catalogue
- **Objectif** : migrations des tables de la section 2.4 (`media_types`, `works` et ses politiques RLS, `anime_dataset_*`, tables de travail `anime_dataset_load_*`, `anime_title_search`, `tag_classifications`, `tag_frequencies`, `tag_corpus`, `manga_snapshots`, `external_ids`, `anime_tmdb_links`, `catalog_corrections`, `adult_overrides`) et de `job_runs` (2.7), schéma Drizzle dans `packages/db`.
- **Exigences** : CAT-09
- **Réf.** : ADR-013, ADR-016, D-29, D-30, D-38, D-41, specs 2.4, V-01, V-03.
- **CA** : contraintes et index de la section 2.4, dont `anime_dataset_scores`, `anime_tmdb_links` (index non unique sur `(tmdb_kind, tmdb_id)`, politiques de 2.2 : `app_api` n'écrit que les lignes `search` et la conversion de saison), les listes `text[]` du socle et leurs index GIN, et `app.normalize_array` ; pas de colonne `last_seen_at` ; tables de travail `unlogged` ; `app_import` seul écrit dans les tables du socle et les tables de travail ; données de référence `media_types` (anime, manga).
- **Tests** : `[CAT-09] adding a media type requires no change to list tables` (test qui insère un type fictif et une entrée) ; test des droits de `app_api` (lecture seule sur le socle, aucun accès aux tables de travail, écriture dans `works` limitée aux manga).
- **Dépend de** : T-106, V-01
- **Taille** : M

### T-302 — Import hebdomadaire du socle
- **Objectif** : import du socle **dans `apps/jobs/dataset-import`** (cas d'usage et adapters propres, sans NestJS, sur `packages/db`) : chargement en flux dans les tables de travail, calcul des différences en SQL, application en une seule transaction, reconstruction ciblée de l'index de recherche et des fréquences de tags, **correspondances anime → TMDB** (Wikidata et Anime-Lists, 6.5 étape 6, D-41), `job_runs`, workflow hebdomadaire.
- **Exigences** : SRC-01, NFR-OPS-01
- **Réf.** : ADR-013, ADR-024, D-29, D-30, D-38, D-41, specs 2.4, 6.5, 8.1, V-01, V-03 (§ 13.2, § 14.4, § 15.3 ; `scripts/v03_wikidata.py` pour les requêtes SPARQL, `scripts/v03_anime_lists.py` pour la lecture d'Anime-Lists).
- **CA** : release lue dans la ligne de métadonnées, SHA-256 vérifié, release déjà importée → aucune écriture dans le socle ; conversion des URLs `sources` et `relatedAnime` en paires `source:valeur` (motifs de 2.4), URL non reconnues comptées et seuil d'échec fixé ; empreinte calculée sans le score, score mis à jour sur place ; rattachement, fusion (avec transfert des identifiants `dataset`) et scission selon specs 6.5 ; dead entries chargées depuis les 5 fichiers par fournisseur ; taille de la base notée dans `job_runs` ; **WAL du premier import mesuré sur la recette** (V-01 : environ 620 Mo en local) : s'il menace le disque de 2 Go, premier import par lots (catalogue encore vide) ; `tag_corpus` recalculé ; passage hebdomadaire en moins de 10 min sur GitHub Actions (le premier import, catalogue vide, a pris 10 min 43 s le 09/12/2026 : accepté, à optimiser si une semaine ordinaire dépasse, specs 6.5) ; réimport sans changement → **aucune ligne du socle réécrite** ; échec à n'importe quelle étape → catalogue précédent intact ; exécution tracée avec ses compteurs (release, nouvelles, modifiées, inchangées, retirées, fusionnées) ; pic d'espace conforme à l'estimation de V-01 ; connexion par le pooler en mode session (port 5432), `max` du client mesuré et inférieur au pool de 15 connexions serveur par rôle (D-42) ; **correspondances TMDB** : étape exécutée même sans nouvelle release ; une source en échec ne supprime aucune de ses lignes ; priorité `manual` > `wikidata` > `mapping` > `search` respectée ; `TMDB_MAPPING_ANIME_LISTS = disabled` supprime les lignes `mapping` ; le fichier d'Anime-Lists n'est jamais écrit dans le dépôt ni dans un artefact publié, et les fixtures sont synthétiques.
- **Tests** : `[SRC-01] removed dataset entry is marked retired and kept for lists` ; `[SRC-01] dataset merge keeps list entries on the surviving work` ; `[SRC-01] dataset split keeps the work on the line with the same MAL id` ; `[SRC-01] unchanged entry is not rewritten` (vérifie que la ligne n'a pas de nouvelle version, ex. `xmin` inchangé) ; `[SRC-01] score-only change updates the score without rewriting the entry` ; `[SRC-01] merged work hands its dataset ids to the surviving work` ; `[SRC-01] failed import leaves the previous catalog intact` ; `[NFR-OPS-01] import run is recorded in job_runs` (intégration, fixture de quelques lignes).
- **Dépend de** : T-301
- **Taille** : L, livrée en 3 PR successives : `task/T-302-load-diff` (chargement, différences, `job_runs`), `task/T-302-apply` (application, retraits et fusions, index de recherche et fréquences de tags), `task/T-302-tmdb-workflow` (correspondances TMDB, point d'entrée et workflow hebdomadaire). `modifications.jsonl` relève de T-905

### T-303 — Filtrage du contenu adulte à l'import
- **Objectif** : déplacer la liste de V-02 dans `apps/jobs/data/adult-tags.json` et l'appliquer à chaque import, à **toutes** les œuvres du socle et dans les deux sens (D-39) : `excluded` pour le pornographique, `erotica` pour l'érotique. Priorité : correction manuelle > correction de la liste (`adult_overrides`) > tags.
- **Exigences** : SRC-05
- **Réf.** : ADR-018, D-39, specs 2.4, 6.5, V-02 (§ 3, § 9 : requête mesurée, à reprendre).
- **CA** : aucune œuvre pornographique n'est `active` ; sur `2026-47`, 1 690 œuvres exclues et 140 marquées `erotica` ; une nouvelle version de la liste s'applique aux œuvres inchangées, y compris si la release est déjà importée ; une œuvre qui n'est plus classée revient à `active` / `safe` ; une correction manuelle n'est pas écrasée par l'import suivant ; seules les lignes dont le classement change sont écrites ; `job_runs` note la version de la liste, les œuvres reclassées et les corrections sans œuvre.
- **Tests** : `[SRC-05] pornographic dataset entry is excluded` ; `[SRC-05] manual correction wins over tag rule` ; `[SRC-05] list override wins over tag rule` ; `[SRC-05] new list version reclassifies unchanged entries` ; `[SRC-05] entry no longer classified returns to active` ; `[SRC-05] unchanged classification is not rewritten`.
- **Dépend de** : T-302, V-02
- **Taille** : S

### T-304 — Recherche et fiche anime (API)
- **Objectif** : requête CQRS de recherche (plein texte + trigrammes sur `anime_title_search`) et endpoint `GET /catalog/search` (partie anime, filtres de DISC-02). Requête CQRS et endpoint `GET /anime/:id` (`AnimeDetails` : socle + nos décisions, sans enrichissement, 4.3), par symétrie avec le manga (endpoint dans T-306, page dans T-310).
- **Exigences** : DISC-01, DISC-02, NFR-PERF-03, CAT-01 (prép.)
- **Réf.** : ADR-013, specs 3.2, 4.2, 4.3.
- **CA** : résultat en moins de 1 s sur le catalogue complet ; filtres combinables ; pagination ; contenu `erotica` filtré sans `?erotica=1`, `excluded` jamais renvoyé.
- **CA (fiche)** : définit `AnimeDetails` en Zod dans `packages/shared` (report de T-103) et complète specs 3.2. Réponse selon l'état de l'œuvre (4.3) : `merged` → `200` avec `state` et `mergedInto`, `retired` → `200` avec `state`, `excluded` → `404 WORK_NOT_FOUND`.
- **Tests** : `[DISC-01] search finds a work by romaji, English or French title` ; `[DISC-01] one-letter typo still matches` ; `[DISC-02] combined filters all apply` ; `[NFR-PERF-03] search answers under one second on the full catalog` (intégration sur un catalogue synthétique de taille réelle, hors CI rapide, plus une mesure sur la recette dans le test de fumée, specs 10) ; `[CAT-01] excluded work details answer WORK_NOT_FOUND` ; `[CAT-01] merged work details carry the target work` ; `[CAT-01] retired work details stay available with their state` (intégration API).
- **Dépend de** : T-302
- **Taille** : M

### T-305 — Module sources et adaptateur MangaDex
- **Objectif** : ports du module `sources`, adaptateur MangaDex (recherche, détail, auteurs, liens, statistiques, couverture, classement de contenu explicite), adaptateurs « fixtures » et « disabled », cache, jetons sortants et pause sur 429 ou 403.
- **Exigences** : SRC-02, SRC-04, SRC-05, SRC-06, DISPO-03, NFR-MAINT-02, NFR-RES-03
- **Réf.** : ADR-009, ADR-015, ADR-017, ADR-018, ADR-027, D-40, D-45, specs 4.4, 6.3, V-07.
- **CA** : `contentRating` toujours explicite, jamais `pornographic` ; toute réponse `pornographic` rejetée comme introuvable, y compris `GET /manga/{id}`, et `erotica` rejetée sans PREF-02 (D-40, SRC-05 CA3) ; une source désactivée renvoie « absent » sans erreur ; adaptateur remplaçable sans toucher aux cas d'usage ; requêtes et lecture des réponses selon 6.3 (V-07) : `includes[]=cover_art`, note = `rating.bayesian` par `GET /statistics/manga` groupé, liens officiels filtrés (DISPO-03), 400 au corps non JSON accepté ; sur 429 ou 403, source en pause 60 s (4.4) ; URL de couverture signée construite par l'API pour les seules œuvres acceptées (D-45) ; script **`record-fixtures`** (enregistre des réponses réelles, en local uniquement, dans `apps/api/test/fixtures/<source>/`) ; fixtures de V-07 déplacées.
- **Tests** : `[SRC-05] MangaDex requests always set content rating explicitly` ; `[SRC-05] pornographic MangaDex response is treated as not found` ; `[SRC-02] two close requests make a single source call` ; `[SRC-04] disabled source returns empty without error` ; `[SRC-06] MangaDex adapter waits for the shared outbound token` ; `[SRC-06] MangaDex 429 or 403 pauses the source for 60 s` ; `[DISPO-03] only official MangaDex link keys are kept` ; `[SRC-05] cover url is signed only for accepted works` ; `[NFR-MAINT-02] adapters run on recorded fixtures` ; `[NFR-RES-03] swapping an adapter needs no use-case change` (revue + test avec faux adaptateur).
- **Dépend de** : T-113, V-07
- **Taille** : L (découper : ports + fixtures, puis adaptateur HTTP)

### T-306 — Manga : recherche, fiche et snapshot
- **Objectif** : partie manga de `/catalog/search`, `GET /manga/:mangadexId`, `GET /manga/authors/:id`, et **rafraîchissement** d'un `manga_snapshots` existant à la consultation de la fiche (la création au premier référencement se fait au push, T-506).
- **Exigences** : CAT-02, CAT-05, SRC-03 (prép.), DISPO-03
- **Réf.** : D-09, D-45, ADR-015, specs 2.4, 4.3, 6.3, V-07.
- **CA** : aucun lien ni information de chapitre ou de scantrad ; liens officiels non localisés (clés retenues en 6.3) ; `manga_snapshots.cover_file` (nom de fichier, pas d'URL) et `mangadex_rating` bayésienne ; recherche par titre avec `order[relevance]=desc` ; aucune création de snapshot par la simple consultation.
- **CA (types, report de T-103)** : définit `MangaDetails` en Zod dans `packages/shared` (réponse de `GET /manga/:mangadexId`) et complète specs 3.2.
- **Tests** : `[CAT-02] manga details show authors linking to their works` ; `[CAT-02] no chapter or scanlation data is exposed` ; `[CAT-05] author endpoint lists the author's manga` ; `[DISPO-03] only official links are listed`.
- **Dépend de** : T-305
- **Taille** : M

### T-307 — Enrichissement anime via Jikan
- **Objectif** : adaptateur Jikan (contrat Jikan v4, instance Tenrai API retenue par V-08, adresse `JIKAN_BASE_URL`) et `GET /anime/:id/enrichment` : titres EN/FR, synopsis EN, relations typées, personnages, staff ; chaque bloc peut être `null`.
- **Exigences** : CAT-04, CAT-07, LANG-02, LANG-03, SRC-04
- **Réf.** : ADR-014, ADR-015, ADR-029, specs 4.4, 6.3, V-08.
- **CA** : fixtures de `docs/verifications/fixtures/jikan/` (Tenrai) déplacées ; 3 appels par fiche au cache vide (`/full`, `/characters`, `/staff`) ; champs inconnus ignorés ; pause sur 429 (4.4) ; bloc `attributions` « MyAnimeList (via Tenrai) » ; Jikan désactivé ou en panne → blocs `null`, fiche utilisable ; relations vers des œuvres absentes du catalogue renvoyées sans lien.
- **Tests** : `[CAT-07][SRC-04] details render without characters when Jikan is disabled` ; `[CAT-04] relation to a work outside the catalog has no link` ; `[LANG-02] default title alone when localized titles are unavailable` ; `[LANG-03] synopsis falls back to the other interface language`.
- **Dépend de** : T-305, V-08
- **Taille** : M

### T-308 — TMDB : disponibilités et correspondances
- **Objectif** : adaptateur TMDB (disponibilités par pays, synopsis FR, bannière) et correspondance anime → TMDB : lecture de `anime_tmdb_links`, chargée par T-302, recherche titre + année à la demande quand elle est vide (D-41).
- **Exigences** : DISPO-01, LANG-03, UI-09
- **Réf.** : ADR-015, ADR-017, D-41, specs 2.4, 4.4, V-03 (§ 5.3, § 6.2, § 7.3, § 14.4), V-09 (§ 2.1, § 3).
- **CA** :
  - plateformes du pays demandé, et attribution JustWatch fournie ;
  - anime sans correspondance → « disponibilité inconnue » ;
  - plateformes de la saison si elles existent, sinon celles de la série avec « disponibilités de la série » (DISPO-01 CA4) ;
  - film rattaché à `tv:… S0` → recherche `movie` (DISPO-01 CA5) ;
  - recherche selon la règle de V-03 § 7.3 : titre ou synonyme normalisé, année ±1, `original_language = ja`, autre endpoint seulement si le premier ne donne rien, aucun candidat `movie` pour une œuvre `TV`. Le résultat est mémorisé dans `anime_tmdb_links` (`search`, `verified = false`), et un échec reste en cache 7 j ;
  - `tmdb_season_id` converti en numéro de saison par `/tv/{id}` au premier usage ;
  - `tmdb_fetched_at` posé par la recherche, la conversion de saison et la revalidation ; revalidation au-delà de 5 mois (2.4, V-09) ;
  - bloc `attributions` : TMDB pour le synopsis et la bannière, JustWatch pour les disponibilités ; `results.{pays}.link` renvoyé pour le lien « Voir sur TMDB » ; images en `https`, jamais copiées sur nos serveurs ;
  - pause sur 429 TMDB (4.4) ;
  - synopsis de la saison pour une suite, jamais celui de la série (LANG-03 CA1).
- **Tests** : `[DISPO-01] platforms are listed for the selected country` ; `[DISPO-01] unmapped anime reports unknown availability` ; `[UI-09] banner url is returned when TMDB has one` ; `[LANG-03] French synopsis comes from TMDB` ; `[DISPO-01] season providers are used when the season has some` ; `[DISPO-01] series providers are labelled when the season has none` ; `[DISPO-01] movie attached to season 0 is searched as a movie` ; `[DISPO-01] search rejects a movie candidate for a TV work` ; `[LANG-03] sequel shows the season synopsis, never the series one`.
- **Dépend de** : T-302, T-305, V-03, V-09
- **Taille** : M

### T-309 — Fiche anime
- **Objectif** : page `/anime/[id]` (Server Component) avec `WorkHeader`, champs du socle, îlot d'enrichissement, `WhereToWatch`, `RelationList`, `CharacterList`, `AttributionNote`.
- **Exigences** : CAT-01, CAT-03, CAT-04, CAT-08, DISPO-02, UI-09, NFR-PERF-02
- **Réf.** : specs 7.1–7.3, V-09 § 5.
- **CA** : champs absents omis ; bannière ou fond flouté (fichier TMDB affiché sans modification) ; bloc « Où regarder » avec sélecteur de pays si non défini et mention « Données de disponibilité : JustWatch » (DISPO-01 CA2), lien facultatif « Voir sur TMDB » ; crédit des sources, dont « Synopsis et images : TMDB » ; quatre états d'écran ; LCP < 2,5 s en profil mobile.
- **CA (état de l'œuvre, 4.3)** : une œuvre fusionnée redirige en `308` vers `/anime/{mergedInto}`. Une œuvre retirée reste consultable avec la mention « retirée du catalogue » (SRC-01 CA1).
- **Tests** : `[CAT-01] missing fields are omitted` ; `[CAT-03] details page renders a work with partial data` ; `[CAT-04] related work in the catalog links to its page` ; `[CAT-08] details show data attributions` ; `[DISPO-02] country selector appears when no country is set` ; `[UI-09] blurred cover background without banner` ; `[NFR-PERF-02] details page LCP under 2.5s` (Playwright, profil mobile) ; `[CAT-01] merged work page redirects to the target work` ; `[CAT-01] retired work page shows the removed from catalog notice`.
- **Dépend de** : T-206, T-208, T-304, T-307, T-308
- **Taille** : M

### T-310 — Fiche manga
- **Objectif** : page `/manga/[mangadexId]` avec auteurs, `OfficialLinks`, note MangaDex et crédit.
- **Exigences** : CAT-02, CAT-08, DISPO-03
- **Réf.** : specs 6.3, 7.1, 7.6, V-07.
- **CA** : crédit MangaDex visible ; les listes longues (tags, auteurs et artistes) suivent UI-12 (`useShowMore`, `ShowMoreButton`, seuils de `list-limits.ts`, T-316 : les auteurs et les artistes sont des lignes de noms, 3 puis « +N », chacun mène à sa page auteur) ; les œuvres liées viennent avec T-317, car `MangaDetails` n'a pas encore de relations ; note bayésienne présentée comme « note MangaDex » ; couverture en 512 px par la route relais ; aucun lien non officiel, domaine de chaque lien affiché ; quatre états d'écran.
- **Tests** : `[CAT-02] manga details page shows status, demographic and authors` ; `[CAT-08] manga details credit MangaDex` (Playwright) ; `[DISPO-03] official links render`.
- **Dépend de** : T-306, T-206, T-208
- **Taille** : S

### T-317 — Relations manga (API et fiche)
- **Objectif** : relations d'un manga sur `GET /manga/:mangadexId` et sur la fiche manga, avec `RelationList`.
- **Exigences** : CAT-02, CAT-04
- **Réf.** : specs 4.3, 6.3, V-07.
- **CA** : `relationships` de type `manga` de `GET /manga/{id}`, avec leur type MangaDex (`sequel`, `prequel`, `adapted_from`…) ; résumés des manga liés lus en un seul appel groupé (`ids[]`), `contentRating[]` explicite, `erotica` selon DISC-07, œuvres `pornographic` jamais renvoyées, œuvres `excluded` omises ; `MangaDetails` gagne les relations (specs 3.2 et 4.3) ; la fiche les affiche avec `RelationList` et le seuil `relations` de `list-limits.ts` (UI-12), le bloc est omis quand il n'y en a pas.
- **Tests** : `[CAT-04] manga relations keep their MangaDex type` ; `[CAT-02] related manga are read in one grouped call with explicit content rating` ; `[CAT-04] manga page lists related works` (Playwright).
- **Dépend de** : T-306, T-310
- **Taille** : M

### T-318 — Lien d'un anime vers le manga adapté
- **Objectif** : lier une relation manga de l'enrichissement anime (Jikan) même sans import MAL : l'API mémorise l'identifiant MAL de chaque manga qu'elle lit (`links.mal`), et une route de résolution au clic couvre les manga jamais lus.
- **Exigences** : CAT-04
- **Réf.** : ADR-017, V-07 § 3.5 et § 5 (E-47), specs 2.4, 4.3, 4.4.
- **CA** : à la lecture d'une fiche manga acceptée (`GET /manga/:mangadexId`) dont `links.mal` est une chaîne de chiffres, la paire MangaDex ↔ MAL est enregistrée dans `external_ids` (`media_type = 'manga'`, sources `mangadex` et `mal`), sans appel supplémentaire. La ligne `works` du manga est créée si besoin, sans snapshot (à confirmer en début de tâche, specs 4.3 et 2.4). Un identifiant MAL déjà associé à un autre manga garde son association, l'écart est journalisé. Les résultats de recherche ne mémorisent rien (volume). Relation manga de l'enrichissement sans correspondance : `malId` dans `typedRelations` (3.2, 4.3), la fiche anime la lie à `/manga/by-mal/{malId}`. Cette route lit `GET /manga/by-mal/:malId?title=` : correspondance mémorisée, sinon recherche MangaDex selon ADR-017 (`order[relevance]=desc`, `limit=10`, `contentRating[]` explicite, `erotica` selon DISC-07, `links.mal` comparé sur toute la page), mémorisée si trouvée, puis redirection `307` vers `/manga/{mangadexId}`. Échec mis en cache (Redis, durée fixée dans la tâche) et page dédiée « manga introuvable sur MangaDex » avec une recherche du titre proposée, jamais un lien cassé (CAT-04 CA2).
- **Tests** : `[CAT-04] manga read memorizes its MyAnimeList id` ; `[CAT-04] related manga without mapping links to the MyAnimeList resolver` ; `[CAT-04] resolver redirects to the manga page when links.mal matches` ; `[CAT-04] unresolved manga shows a dedicated page, never a broken link` (Playwright).
- **Dépend de** : T-306, T-307, T-310
- **Taille** : M

### V-11 — Jikan : endpoints manga de Tenrai
- **Objectif** : vérifier que Tenrai sert les endpoints manga du contrat Jikan v4 (`/manga/{id}/full`, `/manga/{id}/characters`), V-08 n'ayant vérifié que l'anime. Relever la forme des réponses, les relations typées (dont `Adaptation` vers l'anime), les personnages, les titres français et anglais, le synopsis, les limites et une éventuelle clé réservée.
- **Exigences** : prépare CAT-04, CAT-07.
- **Réf.** : V-08, ADR-029, specs 4.4, 6.3.
- **CA** : compte rendu `docs/verifications/V-11.md` ; exemples de réponses dans `docs/verifications/fixtures/jikan/` ; couverture mesurée sur un échantillon d'œuvres populaires et récentes ayant `links.mal` ; décision pour T-319 (faire, adapter ou abandonner) ; specs 6.3 et 4.4 mises à jour.
- **Tests** : —
- **Dépend de** : —
- **Taille** : S

### T-319 — Enrichissement de la fiche manga par Jikan
- **Objectif** : enrichir la fiche manga par Jikan (Tenrai) à partir de `links.mal` : relations typées, dont les adaptations anime, personnages et crédit MyAnimeList.
- **Exigences** : CAT-04, CAT-07, CAT-08
- **Réf.** : V-11, ADR-014, ADR-029, specs 4.3, 4.4, 6.3.
- **CA** : `GET /manga/:mangadexId/enrichment`, de forme alignée sur l'enrichissement anime, chaque bloc `null` quand il manque. Sans `links.mal`, source désactivée, en pause ou en panne : blocs `null`, la fiche MangaDex reste intacte (CAT-07 CA1). Jeton sortant Jikan partagé avec l'anime, cache 7 j frais et 30 j servable (4.5). Relations : un anime est lié par son identifiant MAL dans `external_ids` (en suivant `mergedInto`), un manga par la correspondance de T-318 ou son résolveur. Fusion avec les relations MangaDex de T-317 sans doublon, œuvres exclues omises, `erotica` selon DISC-07. Affichage par `RelationList` et `CharacterList` avec les seuils de `list-limits.ts` (UI-12). Crédit « MyAnimeList (via Tenrai) » selon les `attributions`.
- **Tests** : `[CAT-04] manga page links its anime adaptation` (Playwright) ; `[CAT-07] manga page renders without characters when Jikan is disabled` ; `[CAT-08] manga page credits MyAnimeList when enrichment is shown`.
- **Dépend de** : V-11, T-317, T-318
- **Taille** : M

### T-320 — Mise en page des fiches selon la maquette
- **Objectif** : reprendre la mise en page des fiches anime et manga d'après la maquette `design/screens/Fiche.dc.html`, que T-309 et T-310 n'avaient pas (maquettes exportées dans le dépôt le 18/12/2026).
- **Exigences** : UI-09, UI-10
- **Réf.** : maquette `design/screens/Fiche.dc.html`, `design/README.md`, specs 7.2 (« Fiche anime », « Fiche manga », « Listes longues »), 7.3.
- **CA** : bannière d'environ 300 px qui se fond dans le fond de la page par un dégradé, couverture floutée en repli (UI-09) ; trois colonnes sur grand écran : couverture de 240 px avec l'emplacement des actions de liste (vide jusqu'à T-403, aucun bouton inactif), contenu, encadré latéral de 300 à 380 px ; sous le titre et le titre par défaut, une ligne de méta (format, épisodes ou chapitres, saison ou année, studio ou auteur, note) puis les tags ; synopsis ou résumé sans titre de section ; « Où regarder » (anime) ou « Où lire » (manga) dans la colonne centrale, plateformes et liens en cartes ; personnages en grille de cartes ; « Informations » (clé et valeur) et « Relations » en cartes dans l'encadré latéral. Seuils de `list-limits.ts` et « Voir plus » conservés (UI-12), quatre états d'écran inchangés. Sur mobile, une seule colonne dans l'ordre de lecture de la maquette, sans défilement horizontal à 360 px (UI-10). Composants de `packages/ui` adaptés (variantes en carte de `RelationList`, `CharacterList`, `WhereToWatch`, `OfficialLinks`), stories mises à jour. Écart entre la maquette et les specs (ex. « Changer de pays » en lien, specs 7.2 « le pays reste visible ») : demandé, pas deviné, puis specs 7.2 mises à jour.
- **Tests** : `[UI-09] banner fades into the page background` (Playwright) ; `[UI-10] work pages have no horizontal scroll at 360px` (Playwright, anime et manga) ; tests de bout en bout des fiches adaptés à la nouvelle structure.
- **Dépend de** : T-309, T-310, T-316
- **Taille** : M

### T-311 — Page Découvrir
- **Objectif** : `/discover` : recherche, `FilterBar`, résultats en grille, état dans l'URL, filtres réinitialisables.
- **Exigences** : DISC-01, DISC-02, CAT-06, UI-11
- **Réf.** : specs 7.1, 7.3.
- **CA** : l'URL reproduit la recherche ; message explicite si aucun résultat ; clic sur un genre depuis une fiche → recherche filtrée.
- **CA (tags, T-313)** : les menus « Genres et tags » et « Exclure » lisent `GET /tags` : liste avec recherche intégrée (combobox), genres d'abord puis les autres tags, libellé FR ou EN selon la langue, tag brut quand aucun libellé n'existe. Les tags adultes n'y figurent que si la préférence de contenu érotique est activée (DISC-07). Un groupe `excludeOnly` n'apparaît que dans « Exclure ». L'URL porte les clés de groupe (`genres=`, `exclude=`). Le lien d'un tag sur une fiche garde le type de la fiche et la clé du groupe du tag : `/discover?type=anime&genres=<clé>` (tag du socle) ou `type=manga&genres=<clé>` (nom anglais normalisé du tag MangaDex, jamais son UUID).
- **CA (maquettes)** : `Decouvrir.dc.html` et `DecouvrirMobile.dc.html` du canevas (version `1797689308-e9f9`) recopiées dans `design/screens/` (README, `canvas.json`).
- **CA (deux blocs, T-306)** : les résultats s'affichent en deux sections, Anime et Manga, chacune avec son « voir plus » (pagination propre à son bloc, specs 4.3). Avec `type=anime` ou `type=manga`, une seule section. Un bloc manga en `SOURCE_UNAVAILABLE` affiche un message dans la section Manga seulement, la section Anime reste normale.
- **Tests** : `[DISC-02] search state is shareable by URL` ; `[DISC-01] empty search shows an explicit message` ; `[CAT-06] tag link from an anime page brings the work back in the results` ; `[CAT-06] tag link from a manga page brings the work back in the results` ; `[UI-11] discover shows an explicit offline state`.
- **Dépend de** : T-304, T-306, T-206, T-313
- **Taille** : M

### T-312 — Saisons, classements et populaire
- **Objectif** : endpoints et pages saisons (`/discover/seasons/...`), classements anime et manga, populaire.
- **Exigences** : DISC-03, DISC-04, DISC-05, DISC-06
- **Réf.** : specs 4.3, 7.1, V-07, PO-02.
- **CA** : saison courante par défaut et navigation ; classement anime par score du socle (filtres format/année) ; classement manga par note MangaDex (bayésienne, `order[rating]=desc`, 10 000 œuvres au plus) avec mention de la source ; populaire = saison en cours + précédente (anime), « les plus suivis sur MangaDex » (manga, `order[followedCount]=desc`, sans nombre de follows à côté du rang) ; source indiquée ; 2 appels par page manga (liste, puis statistiques groupées).
- **Tests** : `[DISC-03] current season is shown by default` ; `[DISC-04] anime ranking is ordered by dataset score` ; `[DISC-05] manga ranking credits MangaDex` ; `[DISC-06] popular view states its source`.
- **Dépend de** : T-304, T-306, T-206
- **Taille** : M

### T-313 — Classification et libellés des tags
- **Objectif** : `GET /tags` (tags du socle et de MangaDex, regroupés, avec catégorie et libellés FR/EN), groupes de tags dans la recherche (`genres`, `exclude`), tags masqués retirés de `GET /tags` et de `AnimeDetails`. Prérequis des menus de tags de T-311. Studios et auteurs : T-321.
- **Exigences** : CAT-06, DISC-02, DISC-07
- **Réf.** : specs 2.4 (tags), 4.3 (`GET /catalog/search`, `GET /tags`, `AnimeDetails`), 6.5 (étapes 4 et 5), D-39, V-01, V-02 § 5.
- **CA (liste du socle)** : `apps/jobs/data/tag-labels.json` (version, date, release du socle, seuil mesuré, puis `groups` et `tags`) : chaque tag brut a un `group` ou `hidden: true`, catégorie et libellés FR/EN sont portés par le groupe. Seuil : tags portés par au moins 1 % des œuvres actives (`tag_frequencies` / `tag_corpus`), soit 300 tags sur la release `2026-50` (37 048 œuvres actives, 371 œuvres au moins) : 218 groupes visibles (22 genres, 4 démographies, 23 formats, 166 thèmes, 3 autres) et 32 tags masqués. Libellés relus avant la fusion. Le chargement échoue si un tag n'a ni groupe ni `hidden`, s'il cite un groupe inexistant, ou si un groupe n'est utilisé par aucun tag. L'import charge la liste dans `tag_classifications` (groupe, masquage, catégorie, libellés), ne réécrit que les lignes qui changent, et compte dans `job_runs` les tags au-dessus du seuil sans libellé ni masquage. La classification adulte (`adult-tags.json`, D-39) reste portée par le tag brut, quel que soit son groupe.
- **CA (MangaDex)** : les 77 tags de `GET /manga/tag` (cache existant) ne sont pas stockés en base. Catégorie depuis leur `group` (genre → genre, theme → theme, format → format, content → other), libellé EN de MangaDex, libellé FR de `apps/api/src/catalog/data/mangadex-tag-labels.json` (même format, clé = nom anglais normalisé). Un tag absent du fichier garde son libellé EN et est signalé par un log sans donnée personnelle. `loli` et `shota` sont `exclude_only` : proposés seulement dans « Exclure », jamais dans « Genres et tags » ni sur les fiches, et ignorés s'ils arrivent dans `genres=`.
- **CA (API)** : `GET /tags?source=anime_dataset|mangadex` renvoie une entrée par groupe (clé, catégorie, libellés, tags bruts), genres d'abord. Les tags adultes ne sont listés qu'avec `erotica=1` (DISC-07). Dans `GET /catalog/search`, `genres` et `exclude` portent des clés de groupe : OU dans un groupe, ET entre groupes pour `genres`, exclusion de toute œuvre qui porte un tag du groupe pour `exclude`. Un tag brut reste valide, puisqu'il est la clé de son groupe. Clés de groupe en anglais, alignées sur les noms MangaDex quand le sens est le même. Les tags masqués sont retirés des tags de `AnimeDetails`, côté API.
- **Tests** : `[CAT-06] tag list loading fails on a tag without group, an unknown group or an unused group` ; `[CAT-06] import counts frequent tags without a label` ; `[CAT-06] tags have French and English labels` ; `[CAT-06] mangadex tag groups map to categories` ; `[CAT-06] mangadex tag missing from the label file falls back to English` ; `[CAT-06] hidden tag appears neither in the tag list nor in anime details` ; `[DISC-02] tags of one group match with OR` ; `[DISC-02] tag groups combine with AND` ; `[DISC-02] excluding a group excludes any of its tags` ; `[DISC-02] a raw tag alone stays a valid filter` ; `[DISC-02] exclude-only tags are offered and applied only as exclusions` ; `[DISC-07] adult tags are listed only with erotica`.
- **Dépend de** : T-303, T-304, T-306
- **Taille** : L (migration, chargement et compteur de l'import, endpoint, recherche par groupes, filtrage de `AnimeDetails`, deux fichiers de libellés à relire). Découpée une première fois : studios et auteurs dans T-321.

### T-321 — Pages studio et auteur
- **Objectif** : `GET /studios/:slug` et pages `/studios/[slug]` et `/authors/[mangadexId]` (l'endpoint auteur existe depuis T-306).
- **Exigences** : CAT-05
- **Réf.** : specs 4.3 (`GET /manga/authors/:mangadexAuthorId`), 7.1, 7.3.
- **CA** : le segment `slug` est le nom du studio passé par `app.normalize` puis encodé pour l'URL (`encodeURIComponent` à la création du lien, décodage puis `app.normalize` côté API, comparaison sur l'index GIN existant). Studio inconnu → `404 STUDIO_NOT_FOUND` (nouveau code : `errors.ts`, table 4.2, traductions FR et EN). Œuvres du studio triables par année, 24 par page, règles de DISC-07 et des œuvres exclues comme la recherche. Page auteur sur `GET /manga/authors/:mangadexAuthorId` (`AUTHOR_NOT_FOUND`, `SOURCE_UNAVAILABLE`). Quatre états d'écran (UI-11). Format du segment écrit dans 4.3 et 7.1. Nom affiché d'un studio ou d'un producteur : règle de majuscules et liste relue des noms qu'elle écrit mal (tranché le 31/12/2026, règle en 4.3).
- **Tests** : `[CAT-05] studio page lists its works sortable by year` ; `[CAT-05] studio slug survives a space, a slash, an apostrophe and an accent` ; `[CAT-05] unknown studio answers STUDIO_NOT_FOUND` ; `[CAT-05] author page lists the author's manga`.
- **Dépend de** : T-304, T-306, T-206
- **Taille** : M

### T-314 — Filtre du contenu érotique dans la découverte
- **Objectif** : paramètre `erotica` propagé depuis la préférence vers toutes les requêtes de découverte et de recos ; indicateur de contenu sur les cartes.
- **Exigences** : DISC-07
- **Réf.** : ADR-018, specs 4.3.
- **CA** : préférence désactivée → aucune œuvre érotique, même par recherche exacte ; activée → indicateur visible.
- **Tests** : `[DISC-07] erotica is hidden by default even on exact search` ; `[DISC-07] erotica shows an indicator when enabled`.
- **Dépend de** : T-311, T-406 (à faire **après T-406**, voir l'ordre conseillé)
- **Taille** : S

### T-315 — Résumés d'œuvres
- **Objectif** : `POST /works/summaries` (anime depuis la base, manga depuis les snapshots ou MangaDex) pour alimenter le cache local.
- **Exigences** : CAT-03, NFR-RES-01
- **Réf.** : specs 3.2, 4.3.
- **CA** : 100 identifiants max ; identifiants inconnus ignorés ; manga indisponible → résumé partiel issu du snapshot ; les résumés de manga contiennent `mangadexId` et les tags (utilisés par les recos invité).
- **Tests** : `[CAT-03] summaries tolerate missing fields` ; `[NFR-RES-01] summaries fall back to snapshots when MangaDex is down`.
- **Dépend de** : T-304, T-306
- **Taille** : S

### T-316 — Listes longues repliées
- **Objectif** : règle « Voir plus » des pages (UI-12) : composants `useShowMore` et `ShowMoreButton` dans `packages/ui`, appliqués à la fiche anime (tags, personnages, staff, œuvres liées, studios et producteurs). La fiche manga (T-310) et les pages suivantes les réutilisent.
- **Exigences** : UI-12
- **Réf.** : specs 7.2 (« Listes longues »).
- **CA** : seuils dans `apps/web/src/features/catalog/list-limits.ts` : 12 tags, 6 personnages et 6 membres du staff (par groupe), 6 œuvres liées, 3 noms de studios ou de producteurs puis un bouton « +N ». Pas de repli si un seul élément serait caché. Le bouton bascule « Voir plus (N) » / « Voir moins » (`aria-expanded`, `aria-controls`), le focus reste dessus. La liste est repliée à chaque visite (état non mémorisé).
- **Tests** : `[UI-12] collapses lists over the limit` ; `[UI-12] shows everything when only one item would be hidden` ; `[UI-12] show more expands and collapses` (story) ; `[UI-12] long tag and staff lists collapse behind show more` (Playwright).
- **Dépend de** : T-309
- **Taille** : S

### T-322 — Regrouper les variantes de nom d'un studio
- **Objectif** : une seule page par studio. Le socle donne plusieurs noms au même studio (« kyoto animation » et « kyoto animation co., ltd. »), donc plusieurs pages, et 1 340 œuvres actives en citent deux variantes (release `2026-50`).
- **Exigences** : CAT-05
- **Réf.** : specs 4.3 (`GET /studios/:slug`, « Limite connue » et « Nom affiché »), ADR-016.
- **CA** : la page d'un studio réunit les œuvres de toutes ses variantes, sans doublon, et la fiche anime ne cite le studio qu'une fois. L'URL d'une variante mène à la page du studio. Les données du socle ne sont pas modifiées (ADR-016). **À trancher au début de la tâche** : règle de rapprochement (raison sociale retirée automatiquement, liste relue ou les deux, sans réunir deux studios distincts), nom retenu, et effet sur le filtre `studio` de la recherche. Règle écrite en 4.3.
- **Tests** : `[CAT-05] company name variants lead to one studio page` ; `[CAT-05] a work with two variants of a studio lists it once` ; `[CAT-05] distinct studios are never merged`.
- **Dépend de** : T-321
- **Taille** : M

---

## M4 — Listes et local-first (mode invité)

### T-401 — Domaine des entrées de liste
- **Objectif** : dans `packages/domain`, le modèle d'entrée, `validateEntry` (note, progression ≤ total connu, statut, dates, commentaire), `isDeleted` (D-05) et les règles de transition (proposition de « terminé », fin de revisionnage).
- **Exigences** : LIST-02, LIST-03, LIST-04, LIST-05, LIST-06, LIST-09, CAT-03
- **Réf.** : ADR-011, ADR-027, D-05, specs 3.2.
- **CA** : fonctions pures, sans dépendance ; mêmes résultats côté client et serveur.
- **Tests** : `[LIST-03] progress above known total is rejected` ; `[LIST-03][CAT-03] any progress is accepted when total is unknown` ; `[LIST-04] domain rejects a non-integer score` ; `[LIST-05] domain rejects a finish date before the start date` ; `[LIST-09] domain rejects a comment over 2000 characters` ; `[LIST-03] reaching the total suggests completed` ; `[LIST-06] finishing a rewatch increments the count and sets completed` ; `[LIST-02] an entry has exactly one status`.
- **Dépend de** : T-103
- **Taille** : M

### T-402 — Base locale Dexie
- **Objectif** : `LocalDb` (section 3.1), repositories locaux, hooks `useLiveQuery`, cache des résumés d'œuvres.
- **Exigences** : SYNC-01, ACC-01, NFR-PERF-01
- **Réf.** : ADR-010, specs 3.
- **CA** : écriture et lecture typées (dont `fieldUpdatedAt` et `deletedAt`) ; une modification se voit dans l'interface en moins de 100 ms ; fonctionne sans réseau.
- **Tests** : `[SYNC-01] local write is visible immediately` ; `[ACC-01] guest list works with no server` ; `[NFR-PERF-01] list action reflects in under 100ms` (Playwright).
- **Dépend de** : T-401, T-315
- **Taille** : M

### T-403 — Ajouter et retirer une œuvre
- **Objectif** : bloc « ma liste » sur les fiches (ajouter avec un statut, retirer avec confirmation).
- **Exigences** : LIST-01, CAT-01 (CA2)
- **Réf.** : D-05, specs 7.1.
- **CA** : ajout immédiat ; retrait après confirmation, appliqué selon D-05 (tous les champs remis à leur valeur par défaut, entrée masquée) ; fonctionne même si l'enrichissement est indisponible.
- **Tests** : `[LIST-01] adding a work puts it in the list with its status` ; `[LIST-01] removing asks for confirmation and deletes the entry` ; `[CAT-01] list actions work without enrichment`.
- **Dépend de** : T-402, T-309, T-310
- **Taille** : S

### T-404 — Panneau d'édition
- **Objectif** : `EntryEditor` dans `EntryPanel` (desktop) et `EntrySheet` (mobile), avec `StatusSelect`, `ProgressInput`, `ScoreInput`, `DateField`, rewatch, favori, commentaire.
- **Exigences** : UI-07, LIST-03, LIST-04, LIST-05, LIST-06, LIST-07, LIST-09, NFR-A11Y-03
- **Réf.** : specs 7.2, design system (panneau), maquettes `design/screens/Liste.dc.html` et `ListeMobile.dc.html`.
- **CA** : changer d'entrée met le panneau à jour sans le fermer ; Échap ferme et rend le focus ; dates proposées au passage à « en cours » et « terminé » ; favori uniquement pour une œuvre de la liste ; champs annoncés correctement aux lecteurs d'écran.
- **Tests** : `[UI-07] clicking another entry updates the open panel` ; `[LIST-03] progress input refuses a value above the total` ; `[LIST-04] score input offers 1 to 10 and no score` ; `[LIST-06] rewatch counter can be edited in the panel` ; `[UI-07] escape closes the panel and restores focus` ; `[LIST-05] dates are suggested on status change` ; `[LIST-07] favorite stays when status changes` ; `[LIST-09] comment is saved privately` ; `[NFR-A11Y-03] editor fields have accessible names`.
- **Dépend de** : T-402, T-204, T-205
- **Taille** : L (découper : champs, puis panneau et feuille)

### T-405 — Page Ma liste
- **Objectif** : `/list` : filtres par type et statut, tri, densité cartes / lignes, ouverture du panneau par `?entry=`.
- **Exigences** : LIST-08, UI-08, PREF-05, UI-11
- **Réf.** : specs 7.1, 7.3, maquettes `design/screens/Liste.dc.html` et `ListeMobile.dc.html`.
- **CA** : tris titre, note, progression, dernière modification ; densité mémorisée ; état vide avec invitations ; fonctionne hors ligne.
- **Tests** : `[LIST-08] list can be filtered and sorted` ; `[UI-08] density switches between cards and compact rows` ; `[PREF-05] chosen density is remembered` ; `[UI-11] list works offline`.
- **Dépend de** : T-404, T-206, T-208
- **Taille** : M

### T-406 — Réglages et préférences
- **Objectif** : `/settings` : pays, contenu érotique, langue, thème, densité (stockés dans Dexie, cookies `locale` et `theme`).
- **Exigences** : PREF-01, PREF-02, PREF-03, PREF-04, PREF-05, DISPO-02
- **Réf.** : D-13, D-14, specs 3, 7.1.
- **CA** : contenu érotique désactivé par défaut, activable seulement après confirmation « 18 ans ou plus » (PREF-02 CA1, V-09 E-66) ; pays pré-sélectionné depuis la langue du navigateur, sans géolocalisation ; changements appliqués immédiatement. Le pays de « Où regarder » se lit en un seul point, `useCountry` (`apps/web/src/features/catalog/country.ts`, T-309) : y brancher la préférence Dexie, sans toucher à la fiche. Sans préférence, la règle de T-309 reste (pays seulement si la langue du navigateur en porte un, `fr-FR` → FR, sinon sélecteur en attente d'un choix).
- **Tests** : `[PREF-02] erotica is off by default` ; `[PREF-02] enabling erotica requires age confirmation` ; `[PREF-01] country can be changed at any time` ; `[PREF-03] language can be changed in settings` ; `[PREF-04] theme can be changed in settings` ; `[PREF-05] density can be changed in settings` ; `[DISPO-02] country is preselected from browser language without geolocation`.
- **Dépend de** : T-402, T-203, T-111
- **Taille** : M

### T-407 — Journal d'activité local
- **Objectif** : `deriveActivity` dans le domaine et alimentation de `activityDays` à chaque changement de progression ou de statut **d'origine `user`**.
- **Exigences** : STAT-04, SYNC-08 (prép.)
- **Réf.** : ADR-020, D-16, D-25.
- **CA** : une ligne par œuvre et par jour local ; seules les augmentations de progression comptent ; passage à « terminé » marqué ; aucune activité pour une écriture d'origine `import` ou `migration`.
- **Tests** : `[STAT-04] three episodes added on a day are counted for that day` ; `[STAT-04] progress decrease adds no units` ; `[STAT-04] import writes add no activity`.
- **Dépend de** : T-401, T-402
- **Taille** : S

### T-408 — Accueil tableau de bord
- **Objectif** : `/` : En cours avec +1, Cette saison, Populaire, emplacement « Nouveaux épisodes cette semaine », mini-stats (placeholders branchés en T-802), Pour toi (branché en T-704) ; onboarding si liste vide.
- **Exigences** : UI-06, LIST-03
- **Réf.** : specs 7.1, 7.3, maquettes `design/screens/Main.dc.html` et `AccueilMobile.dc.html`.
- **CA** : jamais vide ; liste vide → onboarding à la place des sections perso ; +1 immédiat ; rangée en erreur masquée sans casser les autres.
- **Tests** : `[UI-06] empty list shows onboarding instead of personal sections` ; `[UI-06][LIST-03] plus one from home updates progress immediately`.
- **Dépend de** : T-405, T-312
- **Taille** : M

### T-409 — Avertissement invité
- **Objectif** : `GuestWarning` visible en mode invité, avec accès à l'export.
- **Exigences** : ACC-02
- **Réf.** : specs 7.2.
- **CA** : visible sur la liste et les réglages en mode invité ; absent en mode compte ; bouton vers l'export (actif après T-602).
- **Tests** : `[ACC-02] guest sees the data loss warning with export`.
- **Dépend de** : T-405
- **Taille** : S

### T-410 — Résilience des pages privées
- **Objectif** : vérifier que liste, progression et stats restent utilisables quand toutes les sources et l'API sont indisponibles.
- **Exigences** : NFR-RES-01, UI-11
- **Réf.** : specs 7.3.
- **CA** : parcours « ouvrir la liste, +1, changer une note » fonctionne réseau coupé.
- **Tests** : `[NFR-RES-01][UI-11] list and progress work with all sources down` (Playwright, réseau coupé).
- **Dépend de** : T-405
- **Taille** : S

---

## M5 — Comptes et synchronisation

> Prérequis : T-601 et T-602 (partie locale) faits à la fin de M4 (voir l'ordre conseillé).

### T-501 — Tables des comptes et RLS
- **Objectif** : migrations `users`, `auth_identities`, `sessions`, `devices` ; fonctions `SECURITY DEFINER` d'authentification ; politiques RLS (`app_api`, `app_jobs`).
- **Exigences** : NFR-SEC-02, NFR-RGPD-01
- **Réf.** : ADR-005, ADR-007, specs 2.5, 2.9.
- **CA** : un utilisateur ne voit que ses lignes même si la requête oublie le filtre ; seules l'identité fournisseur et le pseudo sont stockés.
- **Tests** : `[NFR-SEC-02] RLS hides other users rows even without a filter` ; `[NFR-RGPD-01] only provider id and display name are stored`.
- **Dépend de** : T-106
- **Taille** : M

### T-502 — Connexion Discord et sessions
- **Objectif** : flux OAuth (state, PKCE, scope `identify`), création/récupération de l'utilisateur, session hachée, cookie `__Host-sid`, `SessionGuard`, prolongation et `last_active_at`.
- **Exigences** : ACC-03, NFR-SEC-01, NFR-SEC-05
- **Réf.** : ADR-007, D-03, specs 4.3, V-09 (§ 4.2, § 4.5).
- **CA** : URL d'autorisation avec `identify` seulement ; `state` invalide → refus ; échange du code en `application/x-www-form-urlencoded`, secret en HTTP Basic ; jetons d'accès et de rafraîchissement jamais stockés ; seuls l'identifiant et le pseudo (`global_name`, sinon `username`, tronqué à 64) gardés, pseudo recopié à chaque connexion (ACC-03 CA3) ; aucun autre champ Discord conservé ni journalisé ; 429 ou 5xx de Discord → `/auth/error`, sans nouvel essai ; **vérification manuelle** avec l'appli de test qu'un `code_verifier` faux est refusé, résultat noté dans ADR-007 ; cookie HttpOnly, Secure, SameSite=Lax ; session prolongée au plus une fois par 24 h, plafond 180 j ; connexion fonctionnelle en local et en recette (domaine fixe). L'URL de la politique de confidentialité n'existe qu'avec T-901 : les Developer Terms de Discord (5.a) exigent le lien dans le portail de chaque application, sans échéance, et le portail ne le bloque pas (non documenté, V-09 § 4.2). En recette, seul le porteur du projet se connecte. Ne pas ouvrir la recette à d'autres personnes avant T-901.
- **Tests** : `[ACC-03] authorization request asks only for identify` ; `[ACC-03] invalid state is rejected` ; `[ACC-03] display name is refreshed at each sign-in` ; `[NFR-SEC-01] session cookie is HttpOnly and never in local storage` ; `[NFR-SEC-05] client secret never reaches the browser` ; tests de prolongation et d'expiration (intégration, Discord simulé).
- **Dépend de** : T-501, T-113
- **Taille** : L (découper : flux OAuth, puis sessions et guard)

### T-503 — Compte : profil et déconnexion serveur
- **Objectif** : `GET /me`, `POST /auth/logout` (révocation), bouton de connexion et menu du compte dans la `TopBar`.
- **Exigences** : ACC-08, NFR-SEC-01
- **Réf.** : specs 4.3, V-09 § 4.6.
- **CA** : session révoquée inutilisable immédiatement ; bouton « Se connecter avec Discord » / « Sign in with Discord » avec le logo officiel de Discord non modifié, sans autre emprunt au style de Discord.
- **Tests** : `[ACC-08][NFR-SEC-01] revoked session is rejected`.
- **Dépend de** : T-502, T-207
- **Taille** : S

### T-504 — Tables synchronisées
- **Objectif** : migrations `list_entries`, `preferences`, `activity_days` avec colonnes `*_at` par champ, `version`, `deleted_at`, RLS ; expression `isDeleted` disponible en SQL (D-05).
- **Exigences** : SYNC-04 (prép.), SYNC-08
- **Réf.** : ADR-010, ADR-011, D-05, specs 2.6.
- **CA** : contraintes de la section 2.6 ; index `(user_id, version)`.
- **Tests** : `[SYNC-08] only private data tables are synchronized` (revue + test du périmètre des opérations).
- **Dépend de** : T-501, T-301
- **Taille** : S

### T-505 — Domaine de la fusion
- **Objectif** : `mergeField`, application des opérations (`entry.set`, `entry.delete` champ par champ, `preference.set`, `activity.merge`), plafonnement de l'horodatage, égalité, suppression et résurrection, règles inter-champs sur l'état fusionné, prise en compte de `origin` pour la dérivation d'activité.
- **Exigences** : SYNC-04, SYNC-05, SYNC-06
- **Réf.** : ADR-011, D-05, D-06, D-16, D-25, specs 5.2.
- **CA** : fonctions pures partagées client/serveur ; couverture complète des cas de la section 5.7 ; même état final quel que soit l'ordre d'arrivée d'une suppression et d'une modification concurrentes.
- **Tests** : `[SYNC-04] latest score wins` ; `[SYNC-04] changes to different fields are both kept` ; `[SYNC-04] offline change from yesterday loses to this morning` ; `[SYNC-04] delete and later edit converge in any arrival order` ; `[SYNC-04] delete wins over an edit at the same millisecond` ; `[SYNC-06] future timestamp is capped to server time` ; `[SYNC-05] merged state with finish before start is rejected` ; tests de résurrection et d'égalité.
- **Dépend de** : T-401, T-407, T-504
- **Taille** : M

### T-506 — Push
- **Objectif** : `ApplyBatchCommand` et `POST /sync/push` : verrou par utilisateur, idempotence par appareil, validation, référencement des manga inconnus (création de `works` et du premier `manga_snapshots`), dérivation de l'activité pour les seules opérations `user`, résultats par opération, invalidation du cache des recos (par `users.sync_version`, sans commande Redis, D-44).
- **Exigences** : SYNC-03, SYNC-05, SYNC-06, NFR-SEC-02, NFR-SEC-03, SRC-03
- **Réf.** : ADR-010, ADR-027, D-07, D-09, D-25, specs 5.2.
- **CA** : même lot envoyé deux fois → appliqué une fois ; exception → lot entier annulé ; opération sur l'entrée d'un autre utilisateur rejetée ; lot trop gros → `413` ; source manga en panne → `retry` et arrêt du lot ; opérations `import` et `migration` sans activité dérivée ; suppression d'une entrée absente → `stale` ; `activity.merge` sur une œuvre introuvable → `rejected WORK_NOT_FOUND` ; aucun cas attendu ne lève d'exception.
- **Tests** : `[SYNC-03] resent batch is applied once` ; `[SYNC-05] operation on another user entry is rejected` ; `[SYNC-05] score of 11 is rejected with a code` ; `[SYNC-05] oversized batch is refused` ; `[SYNC-05] delete of an absent entry is stale` ; `[SYNC-05] activity merge on an unknown work is rejected` ; `[SYNC-06] future client time is capped on push` ; `[NFR-SEC-02] push revalidates every operation` ; `[NFR-SEC-03] push is rate limited per user` ; `[SRC-03] first push of an unknown manga stores its snapshot` (intégration).
- **Dépend de** : T-504, T-505, T-306
- **Taille** : L (découper : cas d'usage avec faux ports, puis adapters Drizzle et controller)

### T-507 — Pull
- **Objectif** : `PullQuery` et `GET /sync/pull` : pagination par version, tombstones, `410 SYNC_RESYNC_REQUIRED`. Pas de limitation de débit (D-18).
- **Exigences** : SYNC-02, SYNC-04
- **Réf.** : ADR-010, D-04, D-05, D-07, D-18, specs 5.4.
- **CA** : aucune ligne manquée sous écritures concurrentes ; une même version n'est jamais coupée entre deux pages ; une entrée supprimée (`isDeleted`) est renvoyée comme tombstone.
- **Tests** : `[SYNC-02] pull returns changes since the cursor` ; `[SYNC-02] no row is skipped under concurrent writes` ; `[SYNC-04] tombstones are returned to other devices` ; test du `410` après purge (intégration).
- **Dépend de** : T-504
- **Taille** : M

### T-508 — Moteur de synchronisation du navigateur
- **Objectif** : file d'opérations, compactage, push par lots, pull et rebase, déclencheurs, backoff, Web Locks, `SyncIndicator` branché, resync complète.
- **Exigences** : SYNC-01, SYNC-02, SYNC-03
- **Réf.** : ADR-010, D-18, specs 3.2, 5.3–5.5.
- **CA** : écriture locale + opération dans la même transaction Dexie ; lots de 200 opérations et environ 200 Ko ; `413` → lot coupé en deux (D-36) ; rejet → valeur serveur restaurée avec message traduit ; 401 → reconnexion sans vider la file ; un seul onglet synchronise.
- **Tests** : `[SYNC-01] write and queued operation are atomic` ; `[SYNC-02] indicator shows pending then synced` ; `[SYNC-02] second tab sees changes and does not sync` ; `[SYNC-03] queued changes are sent when the network returns` ; `[SYNC-03] oversized batch is split and sent`.
- **Dépend de** : T-402, T-506, T-507, T-205
- **Taille** : L (découper : file et push, puis pull et rebase, puis onglets et indicateur)

### T-509 — Connexion avec données locales
- **Objectif** : page `/auth/done` : nouvel appareil, conversion des données d'invité en opérations d'origine `migration` + `activity.merge`, push, resync, passage en mode compte.
- **Exigences** : ACC-04, ACC-05
- **Réf.** : ADR-010, D-25, specs 5.6.
- **CA** : inscription → toute la liste et l'activité transférées, sans activité supplémentaire le jour de la connexion ; compte existant → fusion par champ ; échec → données locales conservées et bouton réessayer.
- **Tests** : `[ACC-04] guest list is transferred to the new account` ; `[ACC-04] signing up adds no activity for today` ; `[ACC-05] local and account lists are merged field by field`.
- **Dépend de** : T-508
- **Taille** : M

### T-510 — Déconnexion bloquante
- **Objectif** : `LogoutDialog` : attente de la file vide, déconnexion et vidage ; échec après 3 tentatives → choix « rester connecté » / « me déconnecter quand même » avec export automatique.
- **Exigences** : SYNC-07, NFR-SEC-04, NFR-PERF-05
- **Réf.** : D-15, specs 5.6.
- **CA** : rien ne reste dans le navigateur après déconnexion ; déconnexion immédiate si la file est vide ; export téléchargé avant une déconnexion forcée.
- **Tests** : `[SYNC-07] logout waits for pending changes then clears local data` ; `[SYNC-07] logout is immediate with no pending changes` ; `[SYNC-07] forced logout downloads a full export first` ; `[NFR-SEC-04] no private data remains after logout` ; `[NFR-PERF-05] logout with 50 pending changes completes within 5 seconds`.
- **Dépend de** : T-508, T-602
- **Taille** : M

### T-511 — Scénarios multi-appareils de bout en bout
- **Objectif** : suite Playwright : deux contextes = deux appareils, hors ligne puis retour, deux onglets.
- **Exigences** : SYNC-02, SYNC-03, SYNC-04
- **Réf.** : ADR-026, specs 5.7.
- **CA** : scénarios stables (pas de test intermittent sur 10 exécutions).
- **Tests** : `[SYNC-02] change on device A appears on device B` ; `[SYNC-03] offline edits sync on reconnect` ; `[SYNC-04] concurrent edits on two devices keep both fields`.
- **Dépend de** : T-509, T-513
- **Taille** : M

### T-512 — Suppression de compte
- **Objectif** : `DELETE /me` et parcours dans les réglages (confirmation explicite, export proposé, vidage local).
- **Exigences** : ACC-06, NFR-RGPD-03
- **Réf.** : specs 4.3, 5.6.
- **CA** : toutes les données serveur supprimées (cascade) ; session fermée ; données locales vidées ; impossible sans la confirmation.
- **Tests** : `[ACC-06] account deletion removes all server data` ; `[ACC-06] deletion requires explicit confirmation` ; `[NFR-RGPD-03] erasure leaves no user rows`.
- **Dépend de** : T-503, T-504, T-602
- **Taille** : S

### T-513 — Tests de bout en bout avec la vraie API
- **Objectif** : Playwright lance l'API NestJS en `SOURCES_MODE=fixtures`, avec Postgres et Redis par Testcontainers, à la place de la fausse API de T-309 (`apps/web/e2e/fake-api/`) pour les parcours qui écrivent (synchronisation, compte). La fausse API reste pour les pages publiques si elle suffit.
- **Exigences** : NFR-MAINT-02
- **Réf.** : ADR-026, D-53, specs 9, 10.
- **CA** : base migrée et peuplée d'un catalogue de test au démarrage ; aucun appel réel à une source (`pnpm ci:fixtures-mode`) ; Docker requis et documenté pour `pnpm test:e2e` ; durée de la suite suivie dans la CI.
- **Tests** : `[NFR-MAINT-02] end-to-end API runs in fixtures mode`.
- **Dépend de** : T-105, T-110, T-309, T-502
- **Taille** : M

---

## M6 — Import / export

> T-601 et T-602 (partie locale) se font à la fin de M4 (voir l'ordre conseillé).

### T-601 — Format d'export
- **Objectif** : schéma Zod de l'export (en-tête, préférences, entrées multi-identifiants, activité, compte), publication en JSON Schema, chaîne de convertisseurs de version.
- **Exigences** : NFR-MAINT-03, IO-06 (CA2)
- **Réf.** : ADR-021, specs 6.1.
- **CA** : JSON Schema généré au build ; convertisseur v1 → v1 (identité) en place pour tester la chaîne.
- **Tests** : `[NFR-MAINT-03] export schema is published as JSON Schema` ; `[IO-06] older format versions are upgraded on import`.
- **Dépend de** : T-103
- **Taille** : S

### T-602 — Export JSON
- **Objectif** : export depuis Dexie (invité et compte) et `GET /me/export` (compte, depuis la base).
- **Exigences** : IO-05, NFR-RGPD-03
- **Réf.** : ADR-021, specs 4.3.
- **CA** : contient entrées (commentaire compris), préférences, activité ; pour un compte, pseudo et date de création ; chaque œuvre avec plusieurs identifiants. La partie Dexie se fait en fin de M4 ; `GET /me/export` après T-503.
- **Tests** : `[IO-05] guest can export the full list` ; `[IO-05] account export includes server account data` ; `[IO-05] each entry carries external ids` ; `[NFR-RGPD-03] account export covers every personal data table`.
- **Dépend de** : T-601, T-402 (partie locale) ; T-503 (partie compte)
- **Taille** : M

### T-603 — Réimport JSON
- **Objectif** : import d'un export JSON dans la liste locale : entrées en écritures d'origine `import`, activité du fichier par `activity.merge` (synchronisées en mode compte).
- **Exigences** : IO-06
- **Réf.** : ADR-021, D-16, D-25.
- **CA** : aller-retour sans perte dans une liste vide, activité comprise et **sans activité ajoutée** ; fichier invalide → message traduit.
- **Tests** : `[IO-06] export then import into an empty list is lossless`.
- **Dépend de** : T-602
- **Taille** : S

### T-604 — Lecture du XML MAL
- **Objectif** : parseur du XML MAL dans le navigateur (anime et manga), conversion des statuts, notes, dates, revisionnages ; volumes ignorés (H-02).
- **Exigences** : IO-01
- **Réf.** : D-08, specs 6.1.
- **CA** : fichier jamais envoyé au serveur ; exports MAL et outils AniList → MAL acceptés (fixtures réelles anonymisées).
- **Tests** : `[IO-01] MAL export fields are mapped to entries` ; `[IO-01] XML file is never uploaded` (Playwright, réseau).
- **Dépend de** : T-401
- **Taille** : M

### T-605 — Résolution des identifiants
- **Objectif** : `ResolveBatchCommand` et `POST /imports/resolve` : anime via `external_ids`, manga via correspondance mémorisée sinon recherche MangaDex (`order[relevance]=desc`, `limit=10`) + vérification de `links.mal` sur tous les résultats de la page (V-07), mémorisation.
- **Exigences** : IO-04, SRC-06, NFR-RGPD-08
- **Réf.** : ADR-017, D-08, specs 4.3, 6.3, V-07.
- **CA** : 25 éléments max ; un titre déjà résolu ne coûte aucun appel ; jetons sortants respectés ; corps des requêtes ni journalisé ni envoyé à Sentry (`NoBodyLogging`).
- **Tests** : `[IO-04] MAL manga id is matched through title search and verified link` ; `[IO-04] resolved mapping is reused without source call` ; `[SRC-06] large import respects MangaDex limits` ; `[NFR-RGPD-08] import resolve bodies are not logged`.
- **Dépend de** : T-305, T-301
- **Taille** : M

### T-606 — Assistant d'import
- **Objectif** : `/import` : choix du fichier, lots successifs avec progression, reprise après fermeture, choix global en cas de conflit, rapport, association manuelle des non-reconnus. Entrées écrites avec l'origine `import`.
- **Exigences** : IO-01, IO-02, IO-03, NFR-PERF-04, STAT-04
- **Réf.** : D-08, D-25, specs 7.1, 7.3.
- **CA** : navigation possible pendant l'import ; un `429` met l'import en pause jusqu'au `Retry-After` ; reprise là où il s'était arrêté ; choix « remplacer tout / garder les miennes » une seule fois ; rapport importées / ignorées / non reconnues ; l'import ne crée aucune activité (les stats d'évolution utilisent les dates des entrées).
- **CA (types, report de T-103)** : définit `LocalImport` et `ImportItem` en Zod dans `packages/shared` (tables Dexie `imports` et `importItems`, 3.1, état de l'import dans le navigateur, D-08) et complète specs 3.2.
- **Tests** : `[IO-01] interrupted import resumes where it stopped` ; `[IO-02] report lists unrecognized titles` ; `[IO-02] unrecognized entry can be matched manually` ; `[IO-03] conflict choice applies to the whole import` ; `[NFR-PERF-04] 1000-entry import does not block the interface` ; `[STAT-04] MAL import adds no activity`.
- **Dépend de** : T-402, T-604, T-605, T-208
- **Taille** : L (découper : moteur de lots et reprise, puis interface et rapport)

---

## M7 — Recommandations

### T-701 — Scoring des recommandations
- **Objectif** : dans `packages/domain`, poids, profil TF-IDF (sans IDF pour les manga, D-35), cosinus, départage, explications, suites (section 6.4, relations non typées comprises).
- **Exigences** : RECO-01, RECO-03
- **Réf.** : ADR-019, D-10.
- **CA** : fonctions pures ; résultats déterministes ; profils types testés.
- **Tests** : `[RECO-01] works already in the list are never recommended` ; `[RECO-01] sequel of a completed work is recommended` ; `[RECO-03] each recommendation has a reason` ; `[RECO-03] untyped relation is explained as a related work` ; tests des profils types (mecha, tout noté 8, abandons).
- **Dépend de** : T-401
- **Taille** : M

### T-702 — Candidats
- **Objectif** : requête SQL des candidats anime, candidats manga (snapshots + recherches MangaDex par tags), lecture de `tag_frequencies` et `tag_corpus`.
- **Exigences** : RECO-01
- **Réf.** : ADR-019, specs 6.4.
- **CA** : œuvres retirées, exclues et érotiques (selon la préférence) filtrées ; requête anime < 300 ms sur le catalogue complet.
- **Tests** : `[RECO-01] retired and hidden adult works are not candidates`.
- **Dépend de** : T-302, T-305, T-306
- **Taille** : M

### T-703 — Endpoint des recommandations
- **Objectif** : `ComputeRecommendationsQuery` et `POST /recommendations` (invité sans trace, avec `mangadexId` et tags pour ses manga ; compte avec cache 1 h invalidé par le push).
- **Exigences** : RECO-02, NFR-RGPD-02, RECO-01
- **Réf.** : ADR-019, specs 4.3, 6.4.
- **CA** : corps invité absent des logs, du cache, de la base et de Sentry ; liste vide → réponse vide sans erreur ; les manga d'un invité inconnus du serveur contribuent au profil grâce aux tags envoyés.
- **Tests** : `[RECO-02] guest list leaves no trace after the request` ; `[NFR-RGPD-02] guest recommendation bodies are not logged` ; `[RECO-01] empty list returns no error` ; `[RECO-01] guest manga unknown to the server shape the profile`.
- **Dépend de** : T-701, T-702, T-110
- **Taille** : M

### T-704 — Interface des recommandations et onboarding
- **Objectif** : section « Pour toi » de l'accueil (`RecommendationCard` avec raison), page `/welcome` de notation d'un échantillon varié.
- **Exigences** : RECO-03, RECO-04, RECO-01 (CA2)
- **Réf.** : specs 7.1, maquettes `design/screens/Main.dc.html` et `AccueilMobile.dc.html` (section « Pour toi »).
- **CA** : liste vide → invitation à noter ou importer ; une œuvre notée pendant l'onboarding devient une entrée **terminée**, avec sa note, **sans date** et avec l'origine `import` (D-34) : aucune activité n'est créée.
- **Tests** : `[RECO-04] onboarding scores become regular entries` ; `[RECO-04] onboarding entries are completed with no dates and add no activity` ; `[RECO-01] empty list invites to rate or import` ; `[RECO-03] reason is displayed on each card`.
- **Dépend de** : T-703, T-408
- **Taille** : M

---

## M8 — Statistiques

### T-801 — Calcul des statistiques
- **Objectif** : dans `packages/domain`, temps passé, chapitres lus, répartition par genre, évolution par mois/année (journal d'activité + dates des entrées importées).
- **Exigences** : STAT-01, STAT-02, STAT-03, STAT-04
- **Réf.** : ADR-020, D-25, specs 6.1.
- **CA** : entrées sans durée ou sans date exclues et comptées ; revisionnages inclus ; la date de fin d'une entrée compte comme « terminée » ce mois-là si aucune ligne d'activité `completed` de cette entrée ne la couvre déjà (cas d'une entrée importée puis revisionnée).
- **Tests** : `[STAT-01] entries without duration are excluded and counted` ; `[STAT-02] rereads count in chapters read` ; `[STAT-03] distribution by genre with mean score` ; `[STAT-04] imported entry counts as completed in its finish month` ; `[STAT-04] imported finish date still counts after a later rewatch` ; `[STAT-04] entries without history or date are excluded and counted`.
- **Dépend de** : T-407
- **Taille** : M

### T-802 — Page Stats et mini-stats
- **Objectif** : `/stats` (`StatTile`, `ActivityChart`, `GenreChart`) et mini-stats de l'accueil. Ajoute d'abord la primitive Chart de shadcn/ui (Recharts, D-21), reportée de T-204.
- **Exigences** : STAT-01, STAT-04, UI-06, NFR-A11Y-03
- **Réf.** : D-21, specs 7.2, 7.3, maquette `design/screens/Stats.dc.html`.
- **CA** : fonctionne hors ligne et en invité ; graphiques avec alternative textuelle ; état vide.
- **Tests** : `[STAT-04] monthly chart shows episodes per month` ; `[STAT-01] stats page shows time spent and the count of excluded entries` ; `[UI-06] home mini stats show this month's activity` ; `[NFR-A11Y-03] charts have a text alternative`.
- **Dépend de** : T-801, T-408
- **Taille** : M

---

## M9 — Légal et exploitation

### T-901 — Pages légales
- **Objectif** : mentions légales, politique de confidentialité, CGU, sources et attributions (MDX FR/EN).
- **Exigences** : LEG-01, LEG-02, LEG-03, LEG-04, ACC-07 (CA3), CTR-LEG-03
- **Réf.** : [[cadre-legal]], ADR-016, V-09.
- **CA** : contenu conforme à `specs/legal.md` (sous-traitants, destinataires techniques, Discord, purge après 2 ans sans requête authentifiée) ; textes de V-09 § 5 (logo et mention TMDB, JustWatch, non-affiliation à Discord, paragraphe « Connexion via Discord » de la politique de confidentialité) ; CGU : conditions d'âge de Discord, aucune publicité ni fonction payante ; **nom, adresse et téléphone de Vercel Inc.** relevés sur leur site et datés ; attributions ODbL avec lien vers la publication ; aucune bannière cookies. Saisir l'URL de la politique de confidentialité (et des CGU) dans le portail des applications Discord de test et de prod (V-09 § 4.2, E-62, déplacé depuis T-109).
- **Tests** : `[LEG-01] legal notice shows publisher and host details` ; `[LEG-04] attributions page lists every source and license` ; `[LEG-02] privacy policy lists processors` (test de contenu) ; `[LEG-03] terms mention the two-year deletion` ; `[ACC-07] privacy policy announces deletion after two years without authenticated request` ; `[CTR-LEG-03] no cookie banner is shown`.
- **Dépend de** : T-209
- **Taille** : M

### T-902 — Registre des traitements
- **Objectif** : `docs/processing-register.md` (comptes, synchronisation, journal d'activité, logs de sécurité, limitation de débit, suivi d'erreurs, recos anonymes).
- **Exigences** : NFR-RGPD-05 (revue), NFR-RGPD-04 (revue)
- **Réf.** : ADR-020, ADR-024, [[cadre-legal]].
- **CA** : finalité, base légale, données, durée, sous-traitants pour chaque traitement ; durées alignées sur D-17.
- **Tests** : revue (inscrit dans `review-requirements.json`).
- **Dépend de** : —
- **Taille** : S

### T-903 — Purges quotidiennes
- **Objectif** : `/internal/cleanup` (rôle `app_jobs`) et cron Vercel : comptes inactifs, tombstones, sessions, appareils, tables techniques, snapshots non référencés, informations TMDB de plus de 6 mois (8.2, étape 6).
- **Exigences** : ACC-07, NFR-RGPD-04, NFR-OPS-01, CTR-LIC-03
- **Réf.** : ADR-024, D-04, D-05, D-17, specs 8.2.
- **CA** : compte inactif depuis plus de 2 ans supprimé ; compte actif par la seule synchro conservé ; seules les entrées supprimées au sens de `isDeleted` et plus vieilles que 90 jours sont purgées ; `tombstones_purged_through` mis à jour ; résumés de manga purgés selon specs 8.2 (non rafraîchis depuis 30 jours et sans entrée visible), lignes `works` et `external_ids` des manga conservées ; lignes `anime_tmdb_links` dont `tmdb_fetched_at` a plus de 6 mois purgées selon 2.4 (V-09) ; droits de `app_jobs` conformes à specs 2.2 ; exécution tracée.
- **Tests** : `[ACC-07] account inactive for two years is deleted` ; `[ACC-07] account active through sync only is kept` ; `[NFR-RGPD-04] technical tables are purged after their retention period` ; `[NFR-OPS-01] cleanup run is recorded`.
- **Dépend de** : T-504, T-107
- **Taille** : M

### T-904 — Contrôle quotidien des jobs
- **Objectif** : workflow `job-check.yml` qui échoue si un job a échoué ou ne s'est pas exécuté dans le délai, et appelle `/api/health` en prod et en recette.
- **Exigences** : NFR-OPS-01
- **Réf.** : ADR-024, D-28, specs 8.1.
- **CA** : alerte e-mail GitHub en cas d'échec ; délais : purges 26 h, import 8 j ; l'appel quotidien à la recette maintient sa base Supabase active ; le risque de désactivation des workflows planifiés après 60 jours sans commit est documenté dans le README.
- **Tests** : `[NFR-OPS-01] job check fails when a job is late` (script testé sur des fixtures de `job_runs`).
- **Dépend de** : T-302, T-903
- **Taille** : S

### T-905 — Publication ODbL
- **Objectif** : générer `modifications.jsonl` à chaque import et le publier en artefact de release GitHub, avec le script d'import, sous ODbL.
- **Exigences** : LEG-04, CTR-LIC-01
- **Réf.** : ADR-016.
- **CA** : fichier généré à partir de `works` et `catalog_corrections` ; release GitHub créée ; lien depuis la page des attributions.
- **Tests** : `[LEG-04] modifications file lists our exclusions and corrections`.
- **Dépend de** : T-302, T-901
- **Taille** : S

### T-906 — Passe accessibilité et performance
- **Objectif** : axe sur toutes les pages, parcours clavier complet, vérification des budgets de performance.
- **Exigences** : NFR-A11Y-01, NFR-A11Y-04, NFR-PERF-01, NFR-PERF-02, UI-10
- **Réf.** : ADR-026.
- **CA** : zéro violation axe ; tous les parcours MVP au clavier ; budgets de la section NFR-PERF respectés sur la recette.
- **Tests** : `[NFR-A11Y-04] every page passes axe` ; `[NFR-A11Y-01] main journeys work with keyboard only` ; `[UI-10] all MVP journeys work at 360px` ; `[NFR-PERF-01] list actions stay under 100ms on staging` ; `[NFR-PERF-02] details LCP stays under 2.5s on staging` (ces deux derniers sur la recette, déclarés dans `review-requirements.json`).
- **Dépend de** : T-802, T-606, T-512
- **Taille** : M

---

## M10 — Check-list de lancement public

### T-1001 — Sauvegardes et restauration
- **Objectif** : dépôt privé `backups` (le workflow et son script y vivent, pas dans `apps/jobs`), rôle `app_backup`, workflow `backup.yml` (`pg_dump` quotidien chiffré avec `age`, rotation 30 jours), procédure et test de restauration sur la recette.
- **Exigences** : NFR-OPS-02, CTR-LEG-06
- **Réf.** : ADR-023, specs 8.1.
- **CA** : une sauvegarde par jour ; restauration réussie sur la recette, documentée ; clé privée hors de GitHub.
- **Tests** : `[NFR-OPS-02] backup can be restored on staging` (workflow mensuel du dépôt `backups`, première exécution manuelle ; déclaré dans `review-requirements.json`).
- **Dépend de** : T-109
- **Taille** : M

### T-1002 — Mise à jour légale du lancement
- **Objectif** : ajouter GitHub aux sous-traitants et les sauvegardes au registre ; vérifier les DPA (Vercel, Supabase, Upstash, Sentry, GitHub), dont l'engagement de n'utiliser les données Discord que pour Torii (Developer Terms 12.a), et le chiffrement au repos de Supabase (Developer Terms 5.c) ; procédures d'incident et de fin de licence de `specs/legal.md` (V-09 E-67).
- **Exigences** : NFR-RGPD-05 (revue), LEG-02 (revue)
- **Réf.** : `specs/legal.md` (check-list légale).
- **CA** : politique de confidentialité et registre à jour ; DPA notés dans `docs/` (Upstash : relevé par V-06, version d'avril 2025, à revérifier) ; inscription aux notifications de sous-traitants de trust.upstash.com vérifiée (8.6).
- **Tests** : revue.
- **Dépend de** : T-1001, T-901, T-902
- **Taille** : S

### T-1003 — Validation de la check-list
- **Objectif** : passer la matrice globale de traçabilité en mode bloquant (`--strict`) et valider la check-list NFR-OPS-03.
- **Exigences** : NFR-OPS-03 (revue), NFR-MAINT-01
- **Réf.** : ADR-023, ADR-026, D-31.
- **CA** : matrice complète sans exigence MVP non couverte ; check-list signée dans `docs/launch-checklist.md`.
- **Tests** : `[NFR-MAINT-01] strict global matrix passes` (CI en mode strict) ; NFR-OPS-03 vérifiée en revue (check-list signée).
- **Dépend de** : T-1001, T-1002, T-906
- **Taille** : S

### T-1004 — Mise en production
- **Objectif** : domaine, application Discord de production, variables d'environnement de prod, premier import du socle en prod, vérification de bout en bout.
- **Exigences** : NFR-RGPD-06 (revue), NFR-SEC-05
- **Réf.** : ADR-022, ADR-025, specs 9.
- **CA** : parcours invité et compte vérifiés en prod ; régions confirmées ; aucun secret de recette en prod ; appli Discord de prod : URL de redirection de prod seule, nom et description exacts, URL de la politique de confidentialité de prod saisie dans le portail (V-09 § 4.2). Variable de dépôt GitHub `PROD_ENABLED=true` posée une fois la prod prête : sans elle, `deploy.yml` fait les vérifications et saute migrations et déploiements (T-109). Remplacer les productions de fortune créées par T-109 (premier déploiement de chaque projet, sans variables) par un vrai déploiement de prod, et vérifier que les fonctions tournent en `cdg1`.
- **Tests** : `[NFR-SEC-05] production bundle contains no secret` ; suite Playwright de fumée contre la prod (sans écriture de données réelles hors compte de test ; déclarée dans `review-requirements.json`).
- **Dépend de** : T-1003
- **Taille** : S

---

## Matrice de couverture (exigences MVP → tâches)

Générée par script à partir du cahier v1.3 : chaque exigence MVP a au moins une tâche. La matrice de la CI (T-108) la remplacera par le lien exigence → tests.

| Exigence | Tâches |
|---|---|
| CAT-01 | T-304, T-309, T-403 |
| CAT-02 | T-306, T-310, T-317 |
| CAT-03 | T-107, T-206, T-309, T-315, T-401 |
| CAT-04 | T-307, T-309, T-317, T-318, T-319 |
| CAT-05 | T-306, T-321, T-322 |
| CAT-06 | T-311, T-313 |
| CAT-07 | T-307, T-319 |
| CAT-08 | T-309, T-310, T-319 |
| CAT-09 | T-301 |
| DISC-01 | T-304, T-311 |
| DISC-02 | T-304, T-311, T-313 |
| DISC-03 | T-312 |
| DISC-04 | T-312 |
| DISC-05 | T-312 |
| DISC-06 | T-312 |
| DISC-07 | T-313, T-314 |
| RECO-01 | T-701, T-702, T-703, T-704 |
| RECO-02 | T-703 |
| RECO-03 | T-701, T-704 |
| RECO-04 | T-704 |
| LIST-01 | T-403 |
| LIST-02 | T-103, T-205, T-401 |
| LIST-03 | T-401, T-404, T-408 |
| LIST-04 | T-103, T-401, T-404 |
| LIST-05 | T-103, T-401, T-404 |
| LIST-06 | T-401, T-404 |
| LIST-07 | T-404 |
| LIST-08 | T-405 |
| LIST-09 | T-103, T-401, T-404 |
| STAT-01 | T-801, T-802 |
| STAT-02 | T-801 |
| STAT-03 | T-801 |
| STAT-04 | T-407, T-606, T-801, T-802 |
| DISPO-01 | T-308 |
| DISPO-02 | T-309, T-406 |
| DISPO-03 | T-305, T-306, T-310 |
| IO-01 | T-604, T-606 |
| IO-02 | T-606 |
| IO-03 | T-606 |
| IO-04 | T-605 |
| IO-05 | T-602 |
| IO-06 | T-601, T-603 |
| ACC-01 | T-402 |
| ACC-02 | T-409 |
| ACC-03 | T-502 |
| ACC-04 | T-509 |
| ACC-05 | T-509 |
| ACC-06 | T-512 |
| ACC-07 | T-901, T-903 |
| ACC-08 | T-503 |
| SYNC-01 | T-402, T-508 |
| SYNC-02 | T-205, T-507, T-508, T-511 |
| SYNC-03 | T-506, T-508, T-511 |
| SYNC-04 | T-504, T-505, T-507, T-511 |
| SYNC-05 | T-505, T-506 |
| SYNC-06 | T-505, T-506 |
| SYNC-07 | T-510 |
| SYNC-08 | T-407, T-504 |
| PREF-01 | T-406 |
| PREF-02 | T-406 |
| PREF-03 | T-111, T-406 |
| PREF-04 | T-203, T-406 |
| PREF-05 | T-405, T-406 |
| LANG-01 | T-111 |
| LANG-02 | T-206, T-307 |
| LANG-03 | T-307, T-308 |
| UI-01 | T-203 |
| UI-02 | T-201, T-205 |
| UI-03 | T-207 |
| UI-04 | T-207 |
| UI-05 | T-206, T-209 |
| UI-06 | T-408, T-802 |
| UI-07 | T-404 |
| UI-08 | T-206, T-405 |
| UI-09 | T-308, T-309, T-320 |
| UI-10 | T-209, T-320, T-906 |
| UI-11 | T-208, T-311, T-405, T-410 |
| UI-12 | T-316 |
| LEG-01 | T-901 |
| LEG-02 | T-901, T-1002 |
| LEG-03 | T-901 |
| LEG-04 | T-901, T-905 |
| LEG-05 | T-207 |
| SRC-01 | T-302 |
| SRC-02 | T-305 |
| SRC-03 | T-306, T-506 |
| SRC-04 | T-305, T-307 |
| SRC-05 | T-303, T-305 |
| SRC-06 | T-113, T-305, T-605 |
| NFR-SEC-01 | T-502, T-503 |
| NFR-SEC-02 | T-106, T-501, T-506 |
| NFR-SEC-03 | T-107, T-109, T-113, T-506 |
| NFR-SEC-04 | T-510 |
| NFR-SEC-05 | T-502, T-1004 |
| NFR-SEC-06 | T-107, T-112 |
| NFR-SEC-07 | T-107 |
| NFR-RGPD-01 | T-107, T-501 |
| NFR-RGPD-02 | T-703 |
| NFR-RGPD-03 | T-512, T-602 |
| NFR-RGPD-04 | T-902, T-903 |
| NFR-RGPD-05 | T-902, T-1002 |
| NFR-RGPD-06 | T-106, T-109, T-1004 |
| NFR-RGPD-07 | T-110 |
| NFR-RGPD-08 | T-110, T-605 |
| NFR-RGPD-09 | T-209 |
| NFR-PERF-01 | T-402, T-906 |
| NFR-PERF-02 | T-309, T-906 |
| NFR-PERF-03 | T-304 |
| NFR-PERF-04 | T-606 |
| NFR-PERF-05 | T-510 |
| NFR-I18N-01 | T-111 |
| NFR-I18N-02 | T-111 |
| NFR-I18N-03 | T-111 |
| NFR-I18N-04 | T-103, T-104 |
| NFR-A11Y-01 | T-204, T-906 |
| NFR-A11Y-02 | T-201 |
| NFR-A11Y-03 | T-204, T-404, T-802 |
| NFR-A11Y-04 | T-202, T-906 |
| NFR-RES-01 | T-113, T-315, T-410 |
| NFR-RES-02 | T-113 |
| NFR-RES-03 | T-305 |
| NFR-RES-04 | T-110 |
| NFR-MAINT-01 | T-100, T-101, T-108, T-1003 |
| NFR-MAINT-02 | T-105, T-109, T-305, T-513 |
| NFR-MAINT-03 | T-601 |
| NFR-MAINT-04 | T-102 |
| NFR-MAINT-05 | T-103 |
| NFR-MAINT-06 | T-202 |
| NFR-OPS-01 | T-104, T-302, T-903, T-904 |
| NFR-OPS-02 | T-1001 |
| NFR-OPS-03 | T-1003 |
