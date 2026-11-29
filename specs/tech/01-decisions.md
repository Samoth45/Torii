> Copie de « specs-techniques, section 1 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 1. Décisions prises dans ce document

| ID | Sujet | Décision | Réf. |
|---|---|---|---|
| D-01 | Région Upstash | Paris si disponible à la création, sinon Francfort (V-06) | ADR-022 |
| D-02 | Protection de l'adresse `vercel.app` de l'API | Le **proxy Next.js** (`proxy.ts`) réécrit `/api/*` vers l'API **en ajoutant l'en-tête `x-proxy-secret`** et l'IP du visiteur (D-26). Un guard global NestJS refuse (`403 ORIGIN_REJECTED`) toute requête sans ce secret, sauf `/api/internal/*`, qui exige `Authorization: Bearer <CRON_SECRET>` | ADR-004, NFR-SEC-07 |
| D-03 | Sessions | Identifiant aléatoire de 256 bits (base64url), stocké **haché (SHA-256)**. Cookie `__Host-sid` : `HttpOnly; Secure; SameSite=Lax; Path=/`. **30 jours glissants**, prolongée au plus une fois par 24 h ; **plafond absolu 180 jours**. La prolongation met aussi à jour `last_active_at` (ACC-07) | ADR-007 |
| D-04 | Purge des tombstones | **90 jours** ; un curseur antérieur à la purge → `410 SYNC_RESYNC_REQUIRED` | ADR-010 |
| D-05 | Suppression d'une entrée *(révisé 1.3, précisé 1.4)* | Suppression **champ par champ** : une suppression à l'instant `t` remet à leur valeur par défaut **uniquement les champs dont l'horodatage est antérieur ou égal à `t`** (leur horodatage devient `t` ; à égalité, la suppression l'emporte) et pose `deleted_at = max(deleted_at, t)`. Les champs modifiés après `t` gardent leur valeur. Une suppression visant une entrée absente du serveur est `stale`, sans écriture. L'entrée est **supprimée** si `deleted_at` n'est pas nul et qu'aucun champ n'a un horodatage postérieur à `deleted_at` ; sinon elle est **visible**. Une modification postérieure à la suppression ressuscite donc l'entrée, avec les seuls champs modifiés depuis. Le résultat ne dépend pas de l'ordre d'arrivée des opérations (convergence) | ADR-011, LIST-01, SYNC-04 |
| D-06 | Égalité d'horodatage | La valeur en base est conservée (déterministe grâce à D-07) | ADR-011 |
| D-07 | Curseur de synchronisation | **Compteur de version par utilisateur** (`users.sync_version`), incrémenté sous **verrou transactionnel par utilisateur** | amende ADR-010 |
| D-08 | État de l'import | Toujours dans le navigateur ; le serveur résout des lots d'identifiants, sans état (`POST /api/imports/resolve`) | amende ADR-017 |
| D-09 | Identifiant d'un manga | **UUID v5** dérivé de l'identifiant MangaDex (espace de noms fixe) → ajout hors ligne possible | SRC-03 |
| D-10 | Pondérations des recos | Section 6.4 | ADR-019 |
| D-11 | Erreurs métier | Type `Result<T, E>` maison (`packages/shared`), sans `neverthrow` | ADR-027 |
| D-12 | Règles de dépendances | **dependency-cruiser** | ADR-027, NFR-MAINT-04 |
| D-13 | i18n | **next-intl**, sans préfixe de langue dans les URLs ; langue dans Dexie + cookie `locale` (exempté : personnalisation de l'interface) | LANG-01 |
| D-14 | Thème sans flash | Cookie `theme` lu au rendu serveur pour poser `data-theme` sur `<html>` | UI-01 CA2 |
| D-15 | Déconnexion en échec | 3 tentatives (1 s, 2 s, 4 s), puis dialogue « rester connecté » / « me déconnecter quand même » (export JSON téléchargé d'abord) | SYNC-07 CA4 |
| D-16 | Journal d'activité *(révisé 1.3)* | Dérivé des opérations **d'origine `user`** uniquement (`progress`, `status`), avec la même fonction du domaine côté client et côté serveur. Les opérations d'origine `import` et `migration` ne créent **aucune** activité ; l'historique d'un invité ou d'un fichier JSON est transféré par `activity.merge` (fusion par maximum). Voir D-25 | ADR-020, STAT-04, IO-06 |
| D-17 | Rétention technique | `server_errors` 30 j ; `job_runs` 180 j ; appareils inactifs 200 j ; `manga_snapshots` non référencés 30 j | NFR-RGPD-04 |
| D-18 | Pull périodique | 60 s quand l'onglet est visible + ouverture, retour sur l'onglet, après chaque push. **Pas de limitation de débit sur le pull** (protégé par la session ; économie du quota Upstash) | ADR-010, ADR-009 |
| D-19 | Statut « en revisionnage / en relecture » | Token **`status-repeating`** (même couleur que `status-current` + icône Lucide `repeat`), **appliqué** dans le design system. Libellés : « En revisionnage » (anime), « En relecture » (manga), « Rewatching » / « Rereading » | LIST-02, UI-02 |
| D-20 | Schéma Postgres | Tout dans le schéma **`app`** ; Data API Supabase désactivée | ADR-006 |
| D-21 | Graphiques | Composant Chart de shadcn/ui (Recharts) | STAT-* |
| D-22 | Données côté client | Dexie `useLiveQuery` (local) ; TanStack Query (API) | — |
| D-23 | Redis en local et en CI | Redis + **`serverless-redis-http`** (émule l'API REST Upstash) | ADR-009, ADR-025 |
| D-24 | URLs du front | **En anglais** (`/discover`, `/list`, `/settings`…), comme les endpoints : neutres pour une interface bilingue et stables quelle que soit la langue (NFR-I18N-03) | ADR-028 |
| D-25 | Origine des opérations | Chaque opération `entry.*` et `preference.*` porte `origin` : `user`, `import` ou `migration` (`activity.merge` n'en a pas : c'est toujours un transfert d'historique). Seules les opérations `user` alimentent le journal d'activité. Onboarding : `import` (D-34). Import MAL : `import`, aucune activité (les stats d'évolution utilisent les dates des entrées, STAT-04) ; réimport JSON : entrées `import` + activité du fichier par `activity.merge` ; passage invité → compte : entrées `migration` + activité locale par `activity.merge`. Un client qui ment sur l'origine ne fausse que ses propres stats | ADR-020, STAT-04, IO-06 |
| D-26 | IP réelle derrière le proxy | `proxy.ts` lit l'IP du visiteur avec l'utilitaire officiel **`ipAddress()` de `@vercel/functions`** (Vercel réécrit `x-forwarded-for`, ce qui empêche un client de le falsifier ; à confirmer par un test sur la recette en T-109, repli sur `x-real-ip`) et la transmet dans **`x-client-ip`**. L'API n'utilise `x-client-ip` que si `x-proxy-secret` est valide ; sinon (cron, appels directs refusés) elle ne fait pas de limitation par IP. L'IP est ensuite hachée (4.4) | NFR-SEC-03, ADR-009 |
| D-27 | Tokens de la couleur d'accent | Le vermillon s'appelle **`brand`** dans les tokens (`brand`, `brand-hover`, `brand-text`, `brand-soft`, `on-brand`), pour éviter la collision avec la variable `--accent` de shadcn/ui (fond de survol). Appliqué dans le design system | UI-02, specs 7.4 |
| D-28 | Recette stable | Une **seule recette**, déployée depuis la branche **`staging`** sur des **domaines fixes** en `vercel.app` (D-37 : `torii-staging.vercel.app` pour le front, alias fixe pour l'API). Flux de branches : `task/*` → PR vers `staging` → PR `staging` → `main`. Migrations de recette appliquées à chaque déploiement de `staging`. Les aperçus par PR ne concernent que le front : ils appellent **l'API de recette** en lecture (catalogue), avec la connexion désactivée (`AUTH_ENABLED=false`), puisque Discord refuse leurs adresses. Le proxy de recette envoie le jeton de contournement de la protection des déploiements Vercel (`x-vercel-protection-bypass`). Un appel quotidien maintient la base de recette active | ADR-025, ADR-005 |
| D-29 | Import du socle *(précisé par D-38)* | Chargement du JSONL dans des **tables de travail** (`anime_dataset_load_*`, `unlogged`), calcul des différences en SQL (nouvelles, modifiées, disparues), puis **une seule transaction courte** qui n'applique que les changements. Les entrées inchangées ne sont jamais réécrites ; un échec ne modifie rien. Plus de colonne `last_seen_at` ; la release est notée dans `job_runs.counters` | ADR-013, SRC-01 |
| D-30 | Code partagé API / jobs | Package **`packages/db`** (schéma Drizzle, création des clients, port `Transaction`) partagé par `apps/api` et `apps/jobs`. L'**import du socle vit entièrement dans `apps/jobs`** (l'API ne l'utilise pas). `apps/jobs` n'importe jamais `apps/api` | ADR-027 |
| D-31 | Traçabilité par tâche *(révisé 1.4)* | Contrôle détaillé en section 10. En résumé : branches `task/T-xxx-…` ; **actif à partir de T-109** (première tâche avec CI) ; la PR doit **ajouter ou modifier** au moins un test portant chaque identifiant contrôlé de la tâche ; grammaire stricte de la ligne « Exigences » ; pas de contrôle sur `dependabot/*`, `staging`, `main` ni sur les tâches V-xx ; tests hors CI déclarés dans `review-requirements.json`. La matrice globale reste un avertissement jusqu'à M10, puis devient bloquante (`--strict`, T-1003) | ADR-026, NFR-MAINT-01 |
| D-32 | Specs dans le repo *(révisé 1.4)* | Copie faite par **T-100** (dépôt vide, avant M0) ; ensuite le repo fait foi et les docs du projet Claude sont figés. **Tous les docs du projet** sont copiés, ainsi que le dossier **`design/`** (export du design system : README, `tokens.json`, composants), car Claude Code ne peut pas lire les artifacts claude.ai. Table de correspondance en fin de section 1 | ADR-026 |
| D-33 | Wikidata | **Plus tard** : aucun besoin du MVP ne l'utilise. Retiré des sources, des limites de débit et des attributions du MVP | CTR-TECH-06, LEG-04 |
| D-34 | Onboarding de notation | Les œuvres notées sont enregistrées avec le statut `completed`, la note, **aucune date**, et l'origine `import` (données déclarées, pas une action datée) : elles ne créent aucune activité | RECO-04, D-25, STAT-04 |
| D-35 | IDF des recos | Anime : `idf(t) = ln(N / (1 + work_count(t)))`, avec `N` lu dans `tag_corpus`. Manga : **pas d'IDF au MVP** (tous les tags pèsent 1), car le corpus de manga connus est trop petit au départ | ADR-019, 6.4 |
| D-37 | Nom et domaines | L'app s'appelle **Torii**. **Aucun domaine payant** au MVP : la prod est servie sur l'adresse `vercel.app` du projet `web` (visée : `torii.vercel.app`, sinon la variante libre attribuée par Vercel, relevée à T-109) ; la recette sur un domaine `vercel.app` fixe associé à la branche `staging` (`torii-staging.vercel.app` ou variante) ; les projets `api` gardent leur adresse `vercel.app`, jamais appelée directement (D-02). `vercel.app` est sur la Public Suffix List : les cookies restent propres à l'hôte (`__Host-sid`, D-03), aucun autre site en `vercel.app` ne peut les lire. Passer plus tard à un domaine personnel ne demande que de changer `APP_ORIGIN`, `DISCORD_REDIRECT_URI` et les URLs de redirection de l'appli Discord | ADR-004, ADR-025, D-28 |
| D-36 | Taille des lots de push | Le client découpe ses lots à **200 opérations et environ 200 Ko** ; sur un `413 BATCH_TOO_LARGE`, il coupe le lot en deux et réessaie | 5.3, 4.4 |
| D-38 | Stockage et empreinte du socle (V-01) | Le score du socle change chaque semaine pour environ 35 % des entrées. Il est donc **exclu de l'empreinte** (`fingerprint` = SHA-256 de la ligne sans `score`) et stocké à part, dans `anime_dataset_scores`, mis à jour sur place seulement si sa valeur arrondie change. Les **listes du socle** (synonymes, tags, studios, producteurs, relations) sont des **colonnes `text[]`** de `anime_dataset_entries`, avec un index GIN sur `tags` et un sur `app.normalize_array(studios)`, et non des tables filles. Les valeurs restent telles quelles (ADR-016). Mesuré sur 4 imports réels : 212 Mo en régime établi et 323 Mo au pic, contre 509 et 624 Mo avec le modèle initial (environ 245–265 et 355–375 Mo sur Supabase, pour un quota de 500 Mo). L'index plein texte des titres est conservé. La taille de la base est notée à chaque import ; le contrôle quotidien alerte au-delà de 400 Mo | ADR-013, ADR-016, SRC-01, V-01 |
| D-39 | Classement adulte du socle (V-02) | Le classement vient d'une **liste versionnée** (`apps/jobs/data/adult-tags.json`) : deux tags, `hentai` → `pornographic` (œuvre `excluded`) et `erotica` → `erotica`, plus des **corrections par œuvre** tirées de MAL (`adult_overrides`, clé `mal:<id>`, règles R3 à R5 et cas limites de V-02). **Aucun appel à MAL pendant l'import** : les décisions MAL sont figées dans la liste, régénérée en rejouant les scripts de V-02. Priorité : correction manuelle > correction de la liste > tags. **Toutes les œuvres du socle sont reclassées à chaque import, dans les deux sens**, par une seule requête qui n'écrit que les lignes qui changent (environ 0,2 s, aucune écriture une semaine ordinaire). Sur `2026-47` : 1 690 œuvres exclues, 140 marquées `erotica`. Le tag seul ne peut pas être assoupli automatiquement par MAL, sauf si MAL classe explicitement l'œuvre `Erotica` (R3) | ADR-018, SRC-05, DISC-07, 6.5, V-02 |
| D-40 | Contrôle du classement des réponses MangaDex (V-02) | Le défaut de `contentRating[]` est `[safe, suggestive, erotica]`, et `GET /manga/{id}` n'a pas de filtre : il renvoie aussi les œuvres `pornographic`. Les requêtes gardent un `contentRating[]` explicite, **et** l'adaptateur rejette toute réponse dont `attributes.contentRating` vaut `pornographic` (traitée comme introuvable), ainsi que `erotica` quand PREF-02 est inactif | ADR-018, SRC-05, PREF-02, V-02 |

**Correspondance des fichiers dans le repo (D-32)**

| Source (projet Claude) | Fichier dans le repo |
|---|---|
| cahier des charges | `specs/requirements.md` |
| glossaire (section 0.2) | `specs/glossary.md` |
| specs, section 0 (versions) | `specs/tech/00-versions.md` |
| section 1 (décisions D-xx) | `specs/tech/01-decisions.md` |
| section 2 (modèle de données) | `specs/tech/02-data-model.md` |
| section 3 (stockage local) | `specs/tech/03-local-storage.md` |
| section 4 (API) | `specs/tech/04-api.md` |
| section 5 (protocole de sync) | `specs/tech/05-sync-protocol.md` |
| section 6 (back) | `specs/tech/06-backend.md` |
| section 7 (front) | `specs/tech/07-frontend.md` |
| section 8 (exploitation) | `specs/tech/08-operations.md` |
| section 9 (variables) | `specs/tech/09-environment.md` |
| section 10 (traçabilité) | `specs/tech/10-traceability.md` |
| section 11 (écarts) | `specs/tech/11-adr-deviations.md` |
| décisions d'architecture | `specs/adr/ADR-001.md` … `ADR-028.md` |
| backlog | `specs/backlog.md` |
| design front | `specs/design.md` |
| cadre légal | `specs/legal.md` |
| périmètre fonctionnel | `specs/scope.md` |
| sources de données | `specs/data-sources.md` |
| organisation des CLAUDE.md | appliquée par T-101 (pas de copie) |
| design system (artifact) | `design/` (export), puis `packages/ui/README.md` et `packages/ui/tokens/tokens.json` (T-201) |
