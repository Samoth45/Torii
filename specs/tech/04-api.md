> Copie de « specs-techniques, section 4 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 4. Contrat de l'API

### 4.1 Règles générales
- Base : `https://<origine de l'app>/api` (D-02, D-37 : `torii-app.vercel.app` en prod). JSON UTF-8 en `camelCase`. Dates `YYYY-MM-DD`, horodatages en **millisecondes epoch**.
- **Authentification** : cookie `__Host-sid` ; `401 AUTH_REQUIRED` si absent ou invalide. Le guard met à jour `last_active_at` au plus une fois par 24 h.
- **CSRF** : `SameSite=Lax` + en-tête `x-requested-with: torii` exigé sur toute requête qui modifie l'état + vérification d'`Origin` = `APP_ORIGIN`. *(T-112)* `CsrfGuard`, global, après `ProxySecretGuard` et `CronGuard` : toute méthode autre que `GET`, `HEAD` et `OPTIONS` sans cet en-tête (valeur exacte, envoyé une fois) ou sans `Origin` égal à l'origine d'`APP_ORIGIN` reçoit `403 ORIGIN_REJECTED`. Un `Origin` absent ou `null` est refusé. `/internal/*` en est exempté (appel serveur à serveur du cron, protégé par `CronGuard`). Les aperçus de PR, d'une autre origine, ne peuvent donc pas écrire dans l'API de recette (D-28).
- **IP du visiteur** : lue dans `x-client-ip`, posé par le proxy, et seulement si `x-proxy-secret` est valide (D-26). Une valeur qui n'est pas une adresse IPv4 ou IPv6 est ignorée. Le proxy retire toujours le `x-client-ip` envoyé par le visiteur.
- **Guards globaux** (T-107, D-02) : `ProxySecretGuard` exige `x-proxy-secret` sur toutes les routes sauf `/internal/*`. `CronGuard` exige `Authorization: Bearer <CRON_SECRET>` sur `/internal/*`, et le secret de proxy n'y suffit pas (le proxy l'ajoute à toute requête de visiteur). Échec → `403 ORIGIN_REJECTED`. Secrets comparés en temps constant. Un en-tête répété compte comme absent. La route interne est reconnue sur la route déclarée, quelle que soit la casse de l'URL (Express ignore la casse).
- **Format d'erreur** (aucun texte en langue naturelle, NFR-I18N-04) :
  ```json
  { "error": { "code": "SCORE_OUT_OF_RANGE", "details": { "field": "score" } } }
  ```
- **Validation** : schémas Zod de `packages/shared`, branchés sur la validation Standard Schema de NestJS 12 → `400 VALIDATION_FAILED` avec les chemins fautifs dans `details.paths` (segments joints par des points, ex. `["entries.0.score"]`, chaîne vide pour la racine, T-104).
- **Erreurs du framework** (T-104) : route absente → `404 NOT_FOUND`, JSON illisible → `400 VALIDATION_FAILED` sans `details`, corps au-delà de la limite d'Express (100 ko par défaut, à relever par route quand l'entrée l'exige) → `413 BATCH_TOO_LARGE`. Toute autre exception donne `500 INTERNAL_ERROR` sans `details`. Le journal ne garde que le nom de l'erreur, la pile et le gabarit de route, jamais le message ni le corps.
- **Préfixe** (T-104) : l'app NestJS monte ses routes sous `/api` (`setGlobalPrefix`). Le proxy transmet donc le chemin sans le modifier, et `/health` se joint par `/api/health`.
- **En-têtes de sécurité** (front et API) : CSP stricte (images depuis `'self'`, dont les couvertures MangaDex servies par la route relais, et depuis les CDN listés en 7.6 ; `connect-src` limité à `'self'` et au domaine d'ingestion Sentry du DSN, 7.6), `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restrictive. *(T-112, D-49)* Pages : CSP à nonce posée par `proxy.ts`. API : `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'` sur toute réponse, erreurs comprises, sans `X-Powered-By`.

### 4.2 Codes d'erreur (`packages/shared/src/errors.ts`)
| Code | HTTP | Usage |
|---|---|---|
| `AUTH_REQUIRED` | 401 | pas de session valide |
| `ORIGIN_REJECTED` | 403 | secret de proxy absent, secret de cron invalide sur `/internal/*`, `Origin` ou en-tête CSRF invalide |
| `FORBIDDEN` | 403 | ressource d'un autre utilisateur |
| `VALIDATION_FAILED` | 400 | entrée non conforme au schéma |
| `CONFIRMATION_REQUIRED` | 400 | suppression de compte sans confirmation |
| `NOT_FOUND` | 404 | route ou ressource absente |
| `WORK_NOT_FOUND` | 404 / par opération | œuvre inconnue ou exclue |
| `SCORE_OUT_OF_RANGE` | par opération | note ∉ 1–10 ou non entière |
| `PROGRESS_INVALID` | par opération | négative ou > total connu |
| `STATUS_INVALID` | par opération | statut inconnu |
| `DATES_INCONSISTENT` | par opération | fin < début sur l'état fusionné |
| `COMMENT_TOO_LONG` | par opération | > 2 000 caractères |
| `PREFERENCE_INVALID` | par opération | pays, langue, thème ou densité inconnus |
| `BATCH_TOO_LARGE` | 413 | trop d'opérations ou corps trop gros |
| `RATE_LIMITED` | 429 | limitation de débit (`Retry-After`) |
| `SYNC_RESYNC_REQUIRED` | 410 | curseur antérieur à la purge des tombstones |
| `SOURCE_UNAVAILABLE` | 503 / par opération | source externe en panne et pas de cache servable |
| `OAUTH_STATE_INVALID` | redirection | `state` ou PKCE invalide (ACC-03 CA2) |
| `OAUTH_FAILED` | redirection | refus ou erreur chez Discord |
| `INTERNAL_ERROR` | 500 | exception inattendue (filtre global + Sentry) |
| `AUTHOR_NOT_FOUND` | 404 | auteur ou artiste MangaDex inconnu (`GET /manga/authors/:mangadexAuthorId`, T-306) |
| `STUDIO_NOT_FOUND` | 404 | aucun anime actif du catalogue ne porte ce nom de studio (`GET /studios/:slug`, T-321) |

Un code n'est **jamais réutilisé** avec un autre sens (NFR-MAINT-05). Traductions : `apps/web/messages/{fr,en}.json`, clés `errors.<CODE>`.

### 4.3 Endpoints

**Authentification et compte** (module `accounts`, couches simples)
| Méthode | Route | Auth | Entrée | Sortie |
|---|---|---|---|---|
| GET | `/auth/discord` | — | `?returnTo=/path` | 302 vers Discord (`scope=identify`, `state`, PKCE S256) ; cookie `__Host-oauth` signé, 10 min |
| GET | `/auth/discord/callback` | — | `code`, `state` | crée/retrouve l'utilisateur, crée la session, pose `__Host-sid`, 302 vers `/auth/done?returnTo=…` ; erreur → 302 vers `/auth/error?code=…` |
| POST | `/auth/logout` | oui | — | 204 ; session révoquée, cookie effacé |
| GET | `/me` | oui | — | `{ id, displayName, createdAt }` |
| DELETE | `/me` | oui | `{ confirmation: "DELETE" }` | 204 ; toutes les données supprimées (ACC-06) |
| GET | `/me/export` | oui | — | export JSON complet (format ADR-021), construit depuis la base (IO-05 CA2) |

**Synchronisation** (module `sync`, hexagonal) — protocole en section 5
| Méthode | Route | Auth | Entrée | Sortie |
|---|---|---|---|---|
| POST | `/sync/push` | oui | `PushRequest` | `PushResponse` |
| GET | `/sync/pull` | oui | `?cursor=<n>&limit=<1..1000>` (défaut 500) | `PullResponse` ou `410 SYNC_RESYNC_REQUIRED` |

**Catalogue** (module `catalog` : requêtes CQRS en SQL direct, sans ports ; module `sources` : adaptateurs MangaDex, Jikan, TMDB)
| Méthode | Route | Sortie |
|---|---|---|
| GET | `/catalog/search` `?q&type=anime|manga|all&format&status&year&season&genres&exclude&demographic&studio&sort&page&erotica` | `{ page, anime: { results: WorkSummary[], hasMore } \| null, manga: { results: WorkSummary[], hasMore, error? } \| null }` — anime : Postgres ; manga : MangaDex (proxy + cache) (T-306) |
| GET | `/anime/:id` | `AnimeDetails` (socle + nos décisions, sans enrichissement), avec `state`, voir l'état de l'œuvre ci-dessous |
| GET | `/anime/:id/enrichment?locale&country&erotica` | `AnimeEnrichment` : `{ titles, synopsis, bannerUrl, typedRelations, characters, staff, availability, availabilityStatus, attributions }` — chaque bloc peut être `null` (CAT-07, DISPO-01 CA3), voir ci-dessous (T-307, T-308) |
| GET | `/anime/seasons/:year/:season` `?erotica` | `WorkSummary[]`, toute la saison (DISC-03), voir ci-dessous (T-312) |
| GET | `/anime/rankings` `?format&year&page&erotica` | `{ source: 'anime_dataset', page, results: (WorkSummary & { rank, score })[], hasMore }` (DISC-04, T-312) |
| GET | `/manga/:mangadexId` `?erotica` | `MangaDetails` (auteurs, liens officiels, note MangaDex), voir ci-dessous (T-306) |
| GET | `/manga/rankings` `?page&erotica` | `{ source: 'mangadex', page, results: (WorkSummary & { rank, rating? })[], hasMore }` (DISC-05, T-312) |
| GET | `/popular` `?type=anime\|manga&erotica` | `{ type: 'anime', source: 'anime_dataset', seasons, results }` ou `{ type: 'manga', source: 'mangadex', results }` (DISC-06, T-312) |
| GET | `/studios/:slug` `?sort=year\|score&page&erotica` | `{ studio: { slug, name }, results: WorkSummary[], page, hasMore }` (CAT-05, T-321) |
| GET | `/manga/authors/:mangadexAuthorId` `?sort=year|rating&page&erotica` | `{ author: { id, name }, results: (WorkSummary & { roles })[], page, hasMore }` (CAT-05, T-306) |
| GET | `/tags?source=anime_dataset\|mangadex&erotica` | `{ source, groups: TagGroup[] }`, `TagGroup = { key, category, labelFr, labelEn, tags: string[], excludeOnly }` : classification et libellés des tags (T-313), voir ci-dessous |
| POST | `/works/summaries` | `{ ids: string[] ≤ 100 }` → `WorkSummary[]` (alimente `works` dans Dexie) |

- **`GET /anime/:id` selon l'état de l'œuvre** (`works.state`, 2.4) :
  - `active` : `200`
  - `merged` : `200` avec `state: 'merged'` et `mergedInto` (identifiant de l'œuvre cible). La page `/anime/[id]` redirige en `308` vers `/anime/{mergedInto}` (T-309)
  - `retired` : `200` avec `state: 'retired'`. La page reste consultable, avec la mention « retirée du catalogue » (SRC-01 CA1 : les entrées des listes restent)
  - `excluded` : `404 WORK_NOT_FOUND` (4.2).
  - identifiant inconnu : `404 WORK_NOT_FOUND` ; identifiant qui n'est pas un UUID : `400 VALIDATION_FAILED` (règle générale de validation, 4.1). *(T-304)*
- **`GET /catalog/search`** (T-304) :
  - **Paramètres** : `q` (200 caractères au plus) ; `type` (`all` par défaut) ; `format` (`tv`, `movie`, `ova`, `ona`, `special`, `unknown`) ; `status` (`finished`, `ongoing`, `upcoming`, `unknown`) ; `year` ; `season` (`winter`, `spring`, `summer`, `fall`) ; `genres` et `exclude` ; `demographic` (`shounen`, `shoujo`, `seinen`, `josei`) ; `studio` ; `sort` ; `page` ; `erotica`. Un paramètre de liste se répète (`?genres=a&genres=b`). Un paramètre inconnu est ignoré. Tous les filtres se combinent (DISC-02 CA1).
  - **Groupes de tags** (T-313) : `genres` et `exclude` portent des **clés de groupe** (2.4, `tag_classifications.group_key`). Pour l'anime, une valeur qui est la clé d'un groupe vaut tous les tags bruts du groupe : **OU dans un groupe, ET entre groupes** pour `genres`, et `exclude` écarte toute œuvre qui porte **un** tag d'un des groupes. Une clé vaut aussi le tag brut de même nom, même s'il n'est pas dans le groupe (un tag `games` hors de la liste rejoint le groupe `games`). Une valeur qui n'est la clé d'aucun groupe vaut le tag brut seul : un tag sans doublon est la clé de son propre groupe, un tag hors de la liste reste un filtre valide, et un tag brut d'un groupe demandé seul (`science fiction`) ne trouve que lui-même. Les groupes sont lus dans `tag_classifications` dans la même requête. Pour le manga, les clés sont alignées sur les noms MangaDex : la correspondance par nom ci-dessous s'applique telle quelle à la clé.
  - **`genres` et `exclude`** portent, pour l'anime, sur les **tags bruts du socle** (après développement des groupes) : `genres` exige tous les tags donnés, `exclude` écarte toute œuvre qui en porte un. Les tags reçus sont normalisés (minuscules, espaces retirés aux extrémités et réduits à un seul), la forme des tags du socle : ils sont en minuscules, ce qui laisse la comparaison se faire sur l'index GIN de `tags` sans normaliser la colonne. **Vérifié sur la recette le 12/12/2026** (release `2026-49`) : aucun tag avec une majuscule. Seuls 6 tags portent un accent (`café`, `chūnibyō`, `dōjinshi`, `mangaká`, `senryū`, `shōjo-ai`, 21 œuvres en tout), et ils restent trouvés tels quels, puisque les accents de la saisie sont gardés. Si une release introduit des majuscules, il faudra un index sur `lower` des tags. Un tag inconnu donne moins de résultats, pas une erreur. **10 tags au plus** dans chacun, sinon `400 VALIDATION_FAILED`. T-313 ajoutera libellés et catégories sans changer ce contrat. Ces filtres ne contournent jamais DISC-07 : les œuvres exclues restent invisibles, les œuvres `erotica` restent masquées sans `erotica=1`, même filtrées sur un tag adulte.
  - **Studio** : comparaison sur `app.normalize` (casse et accents ignorés).
  - **Deux blocs** (T-306) : la réponse a toujours la même forme, `{ page, anime, manga }`. Chaque bloc a ses 24 résultats au plus par page, son propre tri et son propre `hasMore`. Un bloc vaut `null` quand son type n'est pas demandé (`type=anime` ou `type=manga`). Les deux blocs sont lus en parallèle. Le front affiche deux sections, chacune avec son « voir plus » (T-311).
  - **Filtres propres à un type** : `format`, `season` et `studio` ne s'appliquent qu'au bloc anime, sans effet sur le bloc manga (ils ne le vident pas). `demographic` ne s'applique qu'au bloc manga. Les autres filtres (`q`, `year`, `status`, `genres`, `exclude`, `erotica`) valent pour les deux blocs.
  - **Bloc anime** : seules les œuvres `active`.
  - **Bloc manga** (MangaDex, proxy + cache, 6.3) : `contentRating[]` toujours explicite. `q` → `title`, `year` → `year`, `demographic` → `publicationDemographic[]`. `status` : `finished` → `completed`, `ongoing` → `ongoing`, `upcoming` et `unknown` n'ont pas d'équivalent et **vident le bloc manga** (sans appel à MangaDex). `genres` et `exclude` sont rapprochés des tags MangaDex **par nom** : la liste `GET /manga/tag` (cache 7 j frais, 30 j servable, 4.5) est indexée par nom anglais normalisé comme les tags reçus (`normalizeTag`). Un tag de `genres` inconnu de MangaDex **vide le bloc manga**, un tag d'`exclude` inconnu est ignoré. `includedTagsMode=AND`, `excludedTagsMode=OR`, posés explicitement. Les clés de groupe du socle reprennent les noms MangaDex de même sens (T-313) : `genres=sci-fi` trouve l'anime et le manga. Tri : `relevance` → `order[relevance]=desc`, `score` → `order[rating]=desc` (note bayésienne), `year` → `order[year]=desc`, `title` → `order[title]=asc`. **La place des valeurs nulles et le départage dans le bloc manga ne sont pas maîtrisés** : c'est MangaDex qui trie. Pages : `offset = (page − 1) × 24`, `hasMore` tant que la page suivante reste dans le total et dans les 10 000 premières œuvres (V-07). Une œuvre dont la ligne `works` est `excluded` est retirée de la page. Chaque résultat est un `WorkSummary` manga : `id` = UUID v5 de l'identifiant MangaDex (D-09), `mangadexId`, `imageUrl` = URL relais signée 256 px (D-45), `tags` = noms anglais normalisés, `total` selon la règle de `MangaDetails`, `state` et `updatedAt` de la ligne `works` si elle existe (sinon `active` et l'heure de la lecture).
  - **MangaDex indisponible** (source en panne, en pause ou sans jeton, sans cache servable) : la réponse reste un `200`, le bloc anime est normal, et le bloc manga vaut `{ results: [], hasMore: false, error: 'SOURCE_UNAVAILABLE' }` (NFR-RES-01). Cette réponse dégradée part en `Cache-Control: no-store`, pour que le CDN ne la garde pas.
  - **Recherche** : trigrammes (`%` et `<%`, similarité de mots) et plein texte `simple` sur `anime_title_search` (titre par défaut et synonymes), servis par leurs index GIN. Pertinence d'une œuvre = meilleure similarité (`similarity`) de ses titres, plus 1 pour un titre exact (V-01 § 8.6). *(Correctif T-304, mesuré sur le runner de CI : p95 de 1 024 ms avant, 114 ms en local après, contre 328 ms.)* Une branche par condition, jointes par `union all` : avec un `or`, chaque candidat de chaque index était relu avec les trois conditions. Une requête de **moins de 3 caractères** (espaces et accents exclus) ne passe que par le plein texte : sans trigramme propre, les trigrammes trouvent des dizaines de milliers de titres et les classent mal (V-01 § 8.6). Dans la transaction de la recherche seulement (`set_config(…, true)`) : **seuil de `%` à 0,5** au lieu de 0,3 (une faute d'une lettre reste trouvée, `<%` couvre les fautes dans un titre plus long) et `enable_seqscan` désactivé, car Postgres estime les opérateurs de `pg_trgm` avec une sélectivité fixe et préférait lire toute la table des titres. La navigation sans `q` n'est pas concernée.
  - **Tri** (`sort`) : `relevance` (décroissante, par défaut avec `q`), `score` (décroissant, par défaut sans `q`), `year` (décroissante), `title` (croissant, sur `app.normalize` du titre par défaut, jamais sur un titre localisé). Score ou année inconnus **toujours en dernier**. `sort=relevance` sans `q` → `400 VALIDATION_FAILED` (pas de bascule silencieuse). **Départage par identifiant d'œuvre** : l'ordre est total, une œuvre n'apparaît pas sur deux pages et n'en disparaît pas.
  - **Pagination** : 24 résultats par page, `page` de 1 à **100** (au-delà, `400 VALIDATION_FAILED` : un décalage profond coûte cher en SQL, les filtres servent à affiner). `hasMore` est calculé en lisant une ligne de plus.
- **`GET /manga/:mangadexId`** (T-306) : identifiant qui n'est pas un UUID → `400 VALIDATION_FAILED`. Ligne `works` `excluded` → `404 WORK_NOT_FOUND`, sans appel à MangaDex. Œuvre inconnue de MangaDex, `pornographic`, ou `erotica` sans `?erotica=1` → `404 WORK_NOT_FOUND` (6.3, DISC-07). MangaDex indisponible sans cache servable → `503 SOURCE_UNAVAILABLE`. `MangaDetails` (3.2) : liens officiels de DISPO-03 avec leur domaine, auteurs et artistes avec leur identifiant MangaDex (page auteur, CAT-05), note bayésienne, couvertures 256 et 512 px par la route relais, crédit `attribution: 'mangadex'`. Pas encore de relations : elles arrivent avec T-317 (`relationships` de type `manga`, résumés lus en un appel groupé). **Aucune liste de chapitres, aucun groupe de scantrad, aucun lien de lecture non officiel** (CAT-02 CA2). `total` n'est donné que pour une œuvre `completed` dont `lastChapter` est un entier positif, lu dans les attributs de `GET /manga/{id}`, jamais par les endpoints de chapitres. Sinon le total est inconnu et la progression n'a pas de borne (LIST-03 CA2).
  - **Rafraîchissement du snapshot** (SRC-03, ADR-015) : si un `manga_snapshots` existe pour ce manga, la lecture de la fiche le met à jour (titres `en` et `fr`, `cover_file`, identifiants des tags, `chapter_count`, statut, démographie, année, `mangadex_rating`, `refreshed_at`). La simple consultation **n'en crée jamais** : la création se fait au premier référencement par une liste (push, T-506). Le classement de contenu (`works.content_rating`) n'est pas mis à jour ici.
- **`GET /manga/authors/:mangadexAuthorId`** (T-306, CAT-05) : identifiant qui n'est pas un UUID → `400 VALIDATION_FAILED`, auteur ou artiste inconnu de MangaDex → `404 AUTHOR_NOT_FOUND`, MangaDex indisponible → `503 SOURCE_UNAVAILABLE`. Œuvres où la personne est auteur ou artiste (`authorOrArtist`, avec `includes[]=author` et `includes[]=artist`), chacune avec ses `roles` (`author`, `artist`, au moins un), sans doublon. MangaDex ne donne pas d'ordre total : toutes les œuvres sont lues (**500 au plus**, 5 pages de 100) puis triées par l'API. `sort=year` (défaut, décroissant) ou `sort=rating` (note bayésienne décroissante), valeurs inconnues en dernier, **départage par identifiant MangaDex**. 24 œuvres par page, `page` de 1 à 100. `contentRating[]` explicite, `erotica` selon `?erotica=1` (DISC-07). Œuvres `excluded` retirées.
- **`GET /studios/:slug`** (T-321, CAT-05) :
  - **Segment `slug`** : nom du studio dans le socle passé par `app.normalize`, encodé par `encodeURIComponent` à la création du lien (`wit%20studio`, `d%2Fvisual`). L'API le décode puis lui applique `app.normalize`, donc la casse et les accents sont ignorés, et le compare sur l'index GIN des studios. Vide ou de plus de 200 caractères → `400 VALIDATION_FAILED`.
  - **Œuvres** : la requête de la recherche filtrée sur le studio (œuvres `active`, `erotica` selon `?erotica=1`). `sort=year` (défaut, décroissant) ou `sort=score` (décroissant), valeurs inconnues en dernier, départage par identifiant. 24 par page, `page` de 1 à 100.
  - **Studio inconnu** : aucune œuvre `active` ne le cite → `404 STUDIO_NOT_FOUND`. Un studio dont toutes les œuvres sont `erotica` est connu : `200` avec une liste vide sans `erotica=1`.
  - **Limite connue** : le socle donne parfois plusieurs noms au même studio (`kyoto animation` et `kyoto animation co., ltd.`). Chaque nom a sa page, les raisons sociales ne sont pas rapprochées (1 340 œuvres actives citent deux variantes d'un même studio, release `2026-50`). Regroupement : T-322.
- **Nom affiché d'un studio ou d'un producteur** (T-321) : le socle ne donne que des minuscules. Une seule fonction de l'API, `companyDisplayName` (`catalog/queries/company-names.ts`), sert `GET /studios/:slug` et `AnimeDetails` (studios et producteurs).
  - **Liste relue** : `catalog/data/company-names.json`, de clé = nom normalisé, ne contient que les noms que la règle écrit mal (MAPPA, ufotable, NHK, `Studio 4°C`) et les noms qui ne diffèrent que par un accent ou une apostrophe, pour qu'une URL n'ait qu'un nom. Elle ne change que la casse, les accents et les apostrophes.
  - **Règle, hors de la liste** : majuscule au début du nom et après un espace, un tiret ou un point, jamais après une apostrophe (« A-1 Pictures », « J.C.Staff », « Brain's Base »).
  - **Affichage seulement** : l'URL, la recherche et le filtre `studio` gardent le nom normalisé, le socle n'est pas modifié (ADR-016).
  - `AnimeDetails.studios` porte `{ slug, name }`, un seul élément par `slug`. `AnimeDetails.producers` porte les noms affichés, sans lien.
- **`AnimeDetails.tags`** (T-313) : tags bruts du socle **sans les tags masqués** (`hidden`), retirés par l'API. Le front affiche le libellé du groupe de chaque tag, un badge par groupe, et lie vers la recherche par la clé du groupe (CAT-06, T-311), à partir de `GET /tags`.
- **`GET /tags`** (T-313, CAT-06) :
  - **Paramètres** : `source` obligatoire (`anime_dataset` ou `mangadex`, sinon `400 VALIDATION_FAILED`) ; `erotica` comme la recherche.
  - **Socle** : une entrée par groupe de `tag-labels.json`, avec ses tags bruts, puis une entrée par tag de `tag_frequencies` (œuvres actives) hors de la liste, de clé égale au tag, catégorie `other`, sans libellé (`labelFr` et `labelEn` nuls : le front affiche le tag brut). Les tags masqués n'apparaissent pas. Ordre : genres, démographies, formats, thèmes, autres, puis par nombre d'œuvres décroissant (le plus fréquent des tags du groupe), départage par clé.
  - **MangaDex** : une entrée par tag de `GET /manga/tag` (cache 7 j frais, 30 j servable, 4.5), de clé = nom anglais normalisé, `tags` = `[clé]`. Catégorie depuis le `group` (2.4). `labelEn` = nom de MangaDex, `labelFr` = `mangadex-tag-labels.json`, sinon le nom anglais, et le tag manquant est signalé par un log `warn` (nom du tag seul, aucune donnée personnelle). Ordre : genres, formats, thèmes, autres, puis par clé. MangaDex indisponible sans cache servable → `503 SOURCE_UNAVAILABLE`.
  - **Exclusion seule** (`excludeOnly`, T-313) : un groupe marqué `exclude_only` dans son fichier de libellés (MangaDex : `loli` et `shota`) n'est proposé que dans le menu « Exclure », jamais dans « Genres et tags », et n'apparaît pas sur les fiches (retiré des tags de `MangaDetails` et des `WorkSummary` manga par l'API). Dans la recherche, une telle clé reçue dans `genres` est **ignorée** (une URL modifiée à la main ne filtre pas dessus) ; dans `exclude`, elle s'applique.
  - **Contenu adulte** (DISC-07) : sans `erotica=1`, un groupe ne liste pas ses tags `erotica`, et disparaît s'il n'en a pas d'autre. Un tag `pornographic` n'est jamais listé.
  - `Cache-Control` des réponses publiques.
- **`AnimeDetails.relations`** (T-304) : les URL `relatedAnime` du socle, résolues par `external_ids` (source et valeur, motifs de 2.4), dans l'ordre du socle. Chaque relation porte le `WorkSummary` de l'œuvre liée, lu dans la même requête HTTP (T-309 n'a aucun appel de plus). `type` vaut `null` : le socle ne donne pas le type de relation, l'enrichissement Jikan l'apportera (T-307). Une œuvre liée **fusionnée** est remplacée par son `mergedInto`. **Exclue** : omise. **`erotica`** : omise sauf avec `?erotica=1` (DISC-07). **Retirée** : gardée, avec son `state`. URL sans œuvre connue omise, jamais l'œuvre elle-même, pas de doublon. Une œuvre `erotica` garde sa fiche (elle peut être dans une liste) : seul son `contentRating` la signale.
- **`GET /anime/:id/enrichment`** (T-307, ADR-014, ADR-029) :
  - **Paramètres** : `locale` (`fr` ou `en`, obligatoire, sinon `400 VALIDATION_FAILED`) ; `erotica` comme pour `GET /anime/:id` ; `country` facultatif, code ISO 3166-1 alpha-2 de la liste officielle, minuscules acceptées et mises en majuscules, code hors liste → `400 VALIDATION_FAILED` (T-308). Le serveur ne déduit jamais le pays (pas de géolocalisation IP) : le front envoie la préférence (PREF-01), sinon le pays tiré de la langue du navigateur (DISPO-02). Identifiant qui n'est pas un UUID → `400 VALIDATION_FAILED`. Œuvre inconnue ou `excluded` → `404 WORK_NOT_FOUND`. Une œuvre fusionnée ou retirée garde son enrichissement.
  - **Identifiant MAL** : le plus petit identifiant `mal` de l'œuvre dans `external_ids` (une œuvre en a parfois deux, 6.5). Sans identifiant MAL, ou avec `SOURCE_JIKAN=disabled`, aucun appel : tous les blocs valent `null`.
  - **Blocs Jikan** : un bloc vaut `null` quand Jikan est désactivé, en panne, en pause ou sans jeton (sans cache servable), ou ne connaît pas l'œuvre (404). Les 3 appels (`/full`, `/characters`, `/staff`) échouent chacun de leur côté : `characters` peut manquer alors que `titles` est là. Une réponse où un bloc manque pour cause de panne part en `Cache-Control: no-store`, comme la recherche dégradée.
    - `titles` : `{ en?, fr? }`, types `English` et `French` de `titles[]`. Le choix du titre principal revient au front (LANG-02, T-206).
    - `synopsis` : `{ text, language }`, dans la langue de `locale` si elle est connue, sinon dans l'autre (LANG-03). Jikan ne donne que l'anglais, le français vient de TMDB (T-308, règle ci-dessous).
    - `typedRelations` : `{ type, mediaType, name, workId, mangadexId? }[]`, dans l'ordre de Jikan. `type` est en `snake_case` (`sequel`, `side_story`, `spin_off`…), et un type inconnu vaut `other`. Un anime est lié par son identifiant MAL dans `external_ids`, en suivant `mergedInto`. Un manga n'est lié que si son identifiant MAL et son identifiant MangaDex sont connus (`external_ids`), car sa page se lit par `mangadexId`. Une œuvre **hors du catalogue** est renvoyée avec `workId: null`, donc sans lien (CAT-04 CA2). **Exclue** : omise. **`erotica`** : omise sauf avec `?erotica=1` (DISC-07). L'œuvre elle-même et les doublons (même type, même œuvre) sont omis.
    - `characters` : `{ name, role: 'main' | 'supporting' }[]`. `staff` : `{ name, positions[] }[]`, positions telles que MAL les écrit. Ni images ni doubleurs.
  - **Blocs TMDB** (T-308, D-41) : la fiche TMDB de l'œuvre vient de `anime_tmdb_links` (règles en 2.4), cherchée à la demande quand la table n'a rien. `SOURCE_TMDB=disabled`, TMDB en panne, en pause ou sans jeton : les blocs TMDB valent `null`, et la réponse part en `Cache-Control: no-store` quand TMDB a échoué.
    - `synopsis` : œuvre rattachée à une série entière (saison `null`, ou saison 1 sans décalage) ou à un film : français de TMDB (`language=fr-FR`), anglais de Jikan, dans l'ordre de `locale` puis de l'autre langue. Œuvre rattachée à une autre saison : synopsis de la saison dans la langue de `locale`, sinon dans l'autre, sinon l'anglais de Jikan, **jamais celui de la série** (LANG-03 CA1). Un synopsis vide chez TMDB compte comme absent.
    - `bannerUrl` : `backdrop_path` de la série ou du film, en `https://image.tmdb.org/t/p/w1280/…`, chargé par le navigateur, jamais copié (UI-09, V-09 § 3.2). Sinon `null` : le front floute la couverture.
    - `availability` : `{ country, providers, seriesFallback, link }`. `providers` : `{ id, name, logoUrl, offers }[]`, une entrée par plateforme avec toutes ses offres (`flatrate`, `free`, `ads`, `rent`, `buy`), dans l'ordre `display_priority` de TMDB puis par nom, logo en `https://image.tmdb.org/t/p/w92/…`. Liste vide : aucune offre dans ce pays. Plateformes de la saison quand la liste n'est pas vide, sinon celles de la série avec `seriesFallback: true` (« disponibilités de la série », DISPO-01 CA4). `link` : `results.{pays}.link`, pour le lien « Voir sur TMDB » (V-09 § 3.3).
    - `availabilityStatus` : `listed` (bloc donné), `country_required` (pas de `country` : le front affiche le sélecteur, DISPO-02), `unknown` (aucune correspondance, « disponibilité inconnue », DISPO-01 CA3 ; aussi sans `country`, puisqu'il n'y a rien à choisir), `source_unavailable` (TMDB en panne, en pause ou sans jeton).
  - **`attributions`** : codes, jamais de texte, le front écrit les mentions.
    - `{ source: 'myanimelist', via: 'tenrai', blocks }` : blocs non `null` venus de Jikan, texte « MyAnimeList (via Tenrai) » (V-08 § 9.3).
    - `{ source: 'tmdb', blocks }` : `synopsis` quand il vient de TMDB, `bannerUrl` (V-09 § 3.1).
    - `{ source: 'justwatch', via: 'tmdb', blocks: ['availability'] }` quand `availability` est donné : texte « Données de disponibilité : JustWatch », sans logo (DISPO-01 CA2, V-09 § 5.2).
    - Liste vide quand aucune source n'a rien donné.
- **Saisons, classements, populaire** (T-312) :
  - **Œuvre classable** (D-54) : score connu, statut `finished` ou `ongoing`, au moins 7 des 10 catalogues du socle. Seules les œuvres `active` apparaissent, sans les `erotica` par défaut (DISC-07).
  - **Saison** : trimestres du calendrier, en UTC (`seasonAt`, `packages/domain`) : l'hiver va de janvier à mars de son année.
  - **`GET /anime/seasons/:year/:season`** : `year` de 1900 à 2100, `season` comme la recherche, sinon `400 VALIDATION_FAILED`. Toute la saison en une réponse (environ 350 œuvres au plus), œuvres à venir comprises : classables par score décroissant, puis les autres par titre (`app.normalize`), départage par identifiant. Saison sans œuvre : liste vide.
  - **`GET /anime/rankings`** : œuvres classables par score décroissant, départage par identifiant. 24 par page, `page` de 1 à 100. `rank` est la place dans le classement filtré, sans ex æquo.
  - **`GET /manga/rankings`** : `order[rating]=desc`, 24 par page, `page` de 1 à 417 (les 10 000 premières œuvres, V-07). 2 appels par page : la liste, puis les statistiques groupées. `rating` est la note bayésienne, absente si MangaDex ne la donne pas. `rank` est la place dans l'ordre de MangaDex : une œuvre `excluded` est retirée et sa place reste vide. MangaDex indisponible sans cache servable → `503 SOURCE_UNAVAILABLE`.
  - **`GET /popular`** : `type` obligatoire. 24 œuvres, sans pagination. Anime : œuvres classables de la saison en cours et de la précédente (`seasons`, la saison en cours d'abord), par score. Manga : `order[followedCount]=desc`, avec la note, jamais le nombre de follows (V-07 § 3.3), mêmes erreurs que le classement manga.
- Paramètre `?erotica=1` seulement si la préférence est activée ; sinon le contenu `erotica` est filtré (DISC-07). Le pornographique n'est jamais renvoyé.
- Réponses publiques : `Cache-Control: public, s-maxage=300, stale-while-revalidate=3600`.

**Import** (module `imports`, hexagonal)
| Méthode | Route | Auth | Entrée | Sortie |
|---|---|---|---|---|
| POST | `/imports/resolve` | facultative | `{ items: [{ rank, mediaType, malId, title }] ≤ 25 }` | `{ results: [{ rank, workId \| null, summary? }] }` — anime : `external_ids` ; manga : correspondance mémorisée, sinon recherche MangaDex par titre + vérification `links.mal` (ADR-017), mémorisée si trouvée |

- Le corps (éléments d'une liste) n'est **ni journalisé, ni envoyé à Sentry** (intercepteur `NoBodyLogging`, NFR-RGPD-08).

**Recommandations** (module `recommendations`, hexagonal)
| Méthode | Route | Auth | Entrée | Sortie |
|---|---|---|---|---|
| POST | `/recommendations` | facultative | invité : `{ list: [{ workId, status, score?, mangadexId?, tags? }] ≤ 5 000, erotica? }` ; compte : `{ erotica? }` | `{ sequels: Recommendation[], forYou: Recommendation[] }`, `Recommendation = { work: WorkSummary, reason: { kind: 'relation'|'content', sourceWorkId?, tags? } }` |

- Invité : pour un **manga**, le navigateur envoie aussi `mangadexId` et `tags` (pris dans son cache `works`), car le serveur ne connaît pas forcément ce manga (pas de snapshot hors des listes de comptes). Les tags reçus servent au profil ; ils ne sont pas stockés.
- Invité : le corps n'est **ni journalisé, ni mis en cache, ni envoyé à Sentry** (RECO-02, NFR-RGPD-02) : intercepteur `NoBodyLogging` + `beforeSend` Sentry.

**Exploitation**
| Méthode | Route | Auth | Sortie |
|---|---|---|---|
| GET | `/health` | secret de proxy | `{ postgres: 'ok'|'down', redis: 'ok'|'down' }` (200 / 503) |
| GET | `/internal/cleanup` | `Bearer CRON_SECRET` | purges (8.2), trace dans `job_runs` |
| GET | `/diagnostics/client-ip` | secret de proxy + `x-diagnostics-token` | `{ ip: string \| null }`, `Cache-Control: no-store`. Absente en prod, `404 NOT_FOUND` sans le bon jeton (D-47) |

### 4.4 Limitation de débit
Entrante (`@upstash/ratelimit`, fenêtre glissante, `analytics: false`, limiteurs créés hors du handler pour garder le cache éphémère des refus), sur les routes sensibles uniquement. Coût : 5 commandes facturées par appel accepté, 3 par refus, 0 par refus servi par le cache éphémère (V-06 § 6) :

| Route | Clé | Limite |
|---|---|---|
| `POST /sync/push` | utilisateur | 60 / min ; lot ≤ 200 opérations ; corps ≤ 256 Ko (le client vise 200 Ko, D-36) |
| `POST /recommendations` | utilisateur, sinon IP hachée | 10 / min |
| `POST /imports/resolve` | utilisateur, sinon IP hachée | 30 / min |
| `GET /auth/*` | IP hachée | 10 / min |

- **Pas de limitation sur `GET /sync/pull`** (D-18) : la route exige une session, et chaque pull limité coûterait plusieurs commandes Redis.
- `POST /imports/resolve` à 30/min : un import de 1 000 entrées demande 40 appels ; un `429` met simplement l'import en pause jusqu'au `Retry-After` (T-606).
- IP = `x-client-ip` transmis par le proxy (D-26) ; IP hachée = `HMAC-SHA256(ip, RATE_LIMIT_SALT)` tronqué à 16 octets ; durée de vie = fenêtre (1 min). Sans IP fiable, la route n'est pas limitée par IP (et l'événement est journalisé).
- Redis indisponible (ou plus lent que 1 s) → pas de limitation (mode dégradé, NFR-RES-01) + erreur Sentry. Le quota Upstash épuisé (les commandes renvoient une erreur, V-06) est traité de la même façon.
- Mise en œuvre (T-113, D-50) : `@RateLimit('syncPush' | 'recommendations' | 'importsResolve' | 'auth')` sur la route. Clé Redis `{prefix}:ratelimit:{policy}:user:{userId}` ou `…:ip:{IP hachée}`.

Sortante (jeton partagé par source, ADR-017) : MangaDex 4 req/s (limite documentée : environ 5 req/s par IP, V-02 ; aucun en-tête `X-RateLimit-*` hors des endpoints à limite propre, V-07 § 4) · Jikan (Tenrai, ADR-029) **2 req/s** (limite documentée : 4 req/s et 120 req/min par IP, sans clé, V-08) · TMDB 20 req/s (limite documentée : environ 40 req/s, modifiable à tout moment, V-03, V-09 § 3.5). Les sources lues par le seul job hebdomadaire (Wikidata : 3 requêtes SPARQL espacées d'au moins 60 s ; Anime-Lists : un téléchargement) ne passent pas par le jeton partagé (6.5, étape 6). Jeton indisponible après 2 s → cache servable si possible, sinon `SOURCE_UNAVAILABLE`. Le jeton est une **fenêtre fixe** d'une seconde par source (`Ratelimit.fixedWindow`, sans cache éphémère) : 3 commandes facturées par appel, 2 par nouvelle tentative pendant l'attente, contre 5 et 3 en fenêtre glissante (D-44). Un jeton reçu après la fin de sa fenêtre est abandonné et redemandé : l'appel partirait dans la fenêtre suivante, hors quota, et une requête arrivée en retard peut être comptée dans une clé déjà expirée (la clé d'une fenêtre expire 1 s après son premier usage). **Redis indisponible → aucun jeton**, donc aucun appel à la source (SRC-06 prime sur le mode dégradé, D-50) : cache servable si possible, sinon `SOURCE_UNAVAILABLE`. Port `OutboundTokens` (`common/rate-limit/`), clé `{prefix}:token:{source}`.

**Pause sur 429 ou 403 MangaDex** (V-07 § 4) : un 429 vaut pour tout `*.mangadex.org`, couvertures comprises, et insister mène à un 403 (bannissement temporaire, durée non documentée). Sur 429 ou 403, l'adaptateur pose une clé `{prefix}:pause:mangadex` (TTL **60 s**) et n'appelle plus la source tant qu'elle existe : cache servable si possible, sinon `SOURCE_UNAVAILABLE`, avec une alerte Sentry. Les IP de sortie de Vercel sont partagées avec d'autres clients : un 429 peut arriver sous notre propre débit. Les couvertures (`uploads.mangadex.org`, hors de la limite de l'API) ne passent pas par le jeton : le cache CDN de la route relais absorbe les répétitions (D-45).

**Pause sur 429 Tenrai** (V-08 § 6) : sur 429, l'adaptateur Jikan pose une clé `{prefix}:pause:jikan`, de TTL égal à `Retry-After` (60 s au moins, ou 60 s si l'en-tête manque), et n'appelle plus la source tant qu'elle existe : cache servable si possible, sinon blocs `null` (ADR-014), avec une alerte Sentry. Tenrai n'envoie aucun en-tête `X-RateLimit-*`. Sa limite est comptée par IP, et les IP de sortie de Vercel sont partagées. Délai d'attente des appels : **5 s**. Une fiche au cache vide coûte 3 appels (`/full`, qui contient les relations, `/characters`, `/staff`).

**Pause sur 429 TMDB** (V-09 § 3.5) : TMDB demande de respecter le 429. Sur 429, l'adaptateur pose une clé `{prefix}:pause:tmdb`, de TTL égal à `Retry-After` (10 s au moins, ou 10 s si l'en-tête manque), et n'appelle plus la source tant qu'elle existe : cache servable si possible, sinon blocs `null` (synopsis, bannière, « disponibilité inconnue »), avec une alerte Sentry.

### 4.5 Cache des sources
- Clé : `{REDIS_PREFIX}:cache:{source}:{resource}:{id}[:{params}]` ; valeur `{ data, fetchedAt }` ; TTL Redis = durée « encore servable » (ADR-015).
- La liste des tags MangaDex (`GET /manga/tag`, clé `…:cache:mangadex:tags:all`) change rarement : **7 j** frais, **30 j** servable (T-306).
- TMDB (T-308) : `…:cache:tmdb:{tv|movie}:{id}:fr-FR` (fiche) et `…:cache:tmdb:season:{id}:{n}:{fr-FR|en-US}`, 7 j / 90 j ; `…:cache:tmdb:providers:{tv:{id}|tv:{id}:season:{n}|movie:{id}}:{PAYS}`, 24 h / 7 j, **une clé par pays**. Les recherches ne sont pas mises en cache : la correspondance garde leur résultat (2.4). Clés de la correspondance, par œuvre : `…:cache:tmdb:match-failure:{workId}` (recherche sans résultat, 7 j), `…:cache:tmdb:dead-link:{workId}` (fiche TMDB disparue, 24 h, aucun appel ni recherche pendant ce temps), `…:cache:tmdb:movie-match:{workId}` (film trouvé pour une œuvre rattachée à la saison 0, 90 j ; aucun film trouvé, 24 h).
- Frais → servi ; périmé mais servable → servi **et** rafraîchi si la source répond ; absent → appel à la source.
- Anti-ruée : verrou `{prefix}:lock:cache:…` (`SET NX`, 10 s), **libéré par son TTL**, sans `DEL` (D-44). Sans le verrou : entrée périmée servie si elle existe, sinon la clé est relue pendant 2 s au plus avant d'appeler la source (D-50).
- Port `SourceCache` et fonction `readThrough` (`common/cache/source-cache.ts`, T-113). Seul `SOURCE_UNAVAILABLE` fait servir une entrée périmée. Redis indisponible → lecture vide, écriture ignorée, erreur Sentry (NFR-RES-01).
- Les clés nécessaires à une même réponse (par exemple les blocs de `/anime/:id/enrichment`) sont lues en **un seul `MGET`**, facturé comme une commande (D-44).
- Coût : 1 commande pour un accès réussi ; environ 6 pour un accès absent ou périmé puis rafraîchi (lecture, verrou, jeton sortant à 3, écriture) (V-06 § 6).
- Préfixes : `dev`, `ci`, `staging`, `prod`. Éviction activée sur la base (8.6) : toutes les clés ont un TTL.
