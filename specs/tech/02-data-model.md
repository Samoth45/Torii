> Copie de « specs-techniques, section 2 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 2. Modèle de données Postgres

### 2.1 Généralités
- **Postgres 17** (Supabase), schéma **`app`**, extensions `pg_trgm`, `unaccent`, `pgcrypto`.
- Tables au pluriel, colonnes en `snake_case`, horodatages `*_at` (`timestamptz`, UTC), dates `*_on` (`date`).
- « Jamais modifié » = `'1970-01-01T00:00:00Z'` (constante `EPOCH`).
- Les règles qui dépendent du catalogue (progression ≤ total) sont vérifiées **dans le domaine**.
- Schéma Drizzle dans **`packages/db`** (D-30) ; migrations Drizzle versionnées (`packages/db/drizzle/`), règle *expand / contract* ; rôles, fonctions et politiques RLS en migrations SQL écrites à la main.

### 2.2 Rôles
| Rôle | Utilisé par | Droits |
|---|---|---|
| `postgres` (propriétaire) | migrations (CI) | tout ; jamais utilisé par l'app |
| `app_api` | API (requêtes utilisateur) | `SELECT` catalogue ; CRUD tables utilisateur **sous RLS** ; `INSERT/UPDATE` `works` **sous RLS limitée aux manga** (`origin = 'mangadex'`, 2.4), `manga_snapshots`, `external_ids` ; `INSERT/UPDATE` `anime_tmdb_links` **sous RLS** : lignes `search` seulement, plus la conversion `tmdb_season_id` → `tmdb_season` sur toutes les lignes (D-41, politiques écrites par T-301), et `DELETE` des seules lignes `search` (revalidation, T-308) ; `INSERT` `server_errors` ; `EXECUTE` `app.auth_*` |
| `app_jobs` | API, `/api/internal/cleanup` | suppressions et mises à jour sur les tables utilisateur via des politiques `TO app_jobs` ; `SELECT` `works` ; `SELECT/DELETE` `manga_snapshots` et `server_errors` ; `SELECT/UPDATE/DELETE` `anime_tmdb_links` (purge des informations TMDB de plus de 6 mois, 8.2, V-09) ; `SELECT/INSERT/UPDATE/DELETE` `job_runs` (`SELECT` sert aux `update … where` et aux `returning`, T-301) |
| `app_import` | `apps/jobs` via GitHub Actions (import du socle, contrôle) | écriture tables du socle et tables de travail `anime_dataset_load_*`, `works`, `external_ids`, `anime_tmdb_links` (lignes `wikidata` et `mapping`), `anime_title_search`, `tag_classifications`, `adult_overrides`, `tag_frequencies`, `tag_corpus`, `job_runs` ; lecture `catalog_corrections` et `media_types` ; `SELECT` sur toutes les tables qu'il écrit ; `TRUNCATE` et `MAINTAIN` (pour `analyze`, T-302) sur les tables de travail ; jamais de `DELETE` sur `works` (SRC-01) ; **aucun accès** aux tables utilisateur |
| `app_backup` *(lancement public)* | `pg_dump` depuis le dépôt privé `backups` | lecture seule du schéma `app` |

Aucun rôle n'a `BYPASSRLS`. `REVOKE ALL ON SCHEMA public, app, drizzle FROM PUBLIC, anon, authenticated` : sans `PUBLIC`, `anon` et `authenticated` gardent par héritage l'`USAGE` que Postgres donne à tous sur `public` (T-106). Les rôles applicatifs reçoivent `USAGE` sur `public` (extensions utilisées par `app.normalize`) et sur `app`, et n'ont aucun droit sur le schéma `drizzle` (suivi des migrations, 2.10).
- **Création** (migration `0001_roles_and_functions`, T-106) : `app_api`, `app_jobs` et `app_import` en `LOGIN NOINHERIT NOBYPASSRLS`, **sans mot de passe** (aucun secret dans une migration). Le mot de passe est posé à la main une fois par environnement (8.4). En local, `pnpm --filter @torii/db db:local-roles` donne à chaque rôle son nom pour mot de passe. `startTestDatabase()` fait de même.

### 2.3 Fonctions utilitaires
```sql
create function app.normalize(t text) returns text
  language sql immutable parallel safe
  as $$ select lower(public.unaccent('public.unaccent'::regdictionary, t)) $$;

-- même normalisation appliquée à chaque élément d'une liste (index des studios du socle, 2.4, V-01)
create function app.normalize_array(t text[]) returns text[]
  language sql immutable parallel safe
  as $$ select array(select app.normalize(x) from unnest(t) x) $$;

-- utilisateur courant, posé par l'API au début de chaque transaction
create function app.current_app_user() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
```

### 2.4 Catalogue
```sql
create table app.media_types (
  code     text primary key,                 -- 'anime', 'manga' ; plus tard 'light_novel', 'manhwa', 'donghua'
  unit     text not null check (unit in ('episode','chapter','volume')),
  label_fr text not null, label_en text not null
);

-- identité générique d'une œuvre (CAT-09) + NOS décisions (ODbL : séparées du socle)
create table app.works (
  id                    uuid primary key,              -- anime : aléatoire ; manga : v5(mangadex_id) (D-09)
  media_type            text not null references app.media_types(code),
  origin                text not null check (origin in ('anime_dataset','mangadex')),
  state                 text not null default 'active'
                        check (state in ('active','retired','merged','excluded')),
  merged_into           uuid references app.works(id),
  content_rating        text not null default 'safe'
                        check (content_rating in ('safe','suggestive','erotica')),
  content_rating_source text check (content_rating_source in ('tag','mal','mangadex','manual')),   -- 'mal' : correction de la liste tirée de MAL (D-39)
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check ((state = 'merged') = (merged_into is not null))
);
create index on app.works (media_type, state);

-- l'API ne crée et ne modifie que des manga (J3-4) ; app_import n'est pas soumis à cette politique
alter table app.works enable row level security;
create policy read_all   on app.works for select to app_api using (true);
create policy write_manga on app.works for insert to app_api with check (origin = 'mangadex');
create policy update_manga on app.works for update to app_api using (origin = 'mangadex') with check (origin = 'mangadex');
create policy import_all on app.works to app_import using (true) with check (true);
create policy jobs_read  on app.works for select to app_jobs using (true);
```
- Le **pornographique n'est jamais une valeur** : une œuvre pornographique du socle reçoit `state = 'excluded'` (SRC-05) ; un manga pornographique n'est jamais demandé à MangaDex, et une réponse MangaDex `pornographic` (possible sur `GET /manga/{id}`, qui ne filtre pas) est rejetée par l'adaptateur (D-40, SRC-05 CA3).
- **`suggestive` n'est jamais attribué aux anime** au MVP : aucune règle du socle ne le donne et aucune exigence ne s'en sert (V-02, E-18). Il reste le vocabulaire MangaDex.

**Socle anime (copie non modifiée, ADR-016)** — écrit uniquement par `app_import`. Les champs viennent d'une ligne de la release cedya77 (schéma réel relevé par V-01, `docs/verifications/V-01.md` § 3). Les listes du socle sont des **colonnes `text[]`** et non des tables filles : c'est 145 Mo de moins (D-38).
```sql
create table app.anime_dataset_entries (
  work_id          uuid primary key references app.works(id),
  default_title    text not null,                -- title
  type             text,                         -- type : TV, MOVIE, OVA, ONA, SPECIAL, UNKNOWN
  episodes         int,                          -- episodes : jamais absent ; 0 = total inconnu (voir ci-dessous)
  status           text,                         -- status : FINISHED, ONGOING, UPCOMING, UNKNOWN
  season           text,                         -- animeSeason.season : WINTER, SPRING, SUMMER, FALL, UNDEFINED
  year             int,                          -- animeSeason.year : facultatif
  picture_url      text,                         -- picture : jamais absent, peut être une image par défaut
  thumbnail_url    text,                         -- thumbnail
  duration_seconds int,                          -- duration.value (unité toujours SECONDS) ; facultatif
  sources          text[] not null,              -- sources : URLs des bases d'origine
  synonyms         text[] not null default '{}', -- synonyms : sans langue
  tags             text[] not null default '{}', -- tags
  studios          text[] not null default '{}', -- studios (minuscules)
  producers        text[] not null default '{}', -- producers (minuscules)
  related_urls     text[] not null default '{}', -- relatedAnime : URLs telles quelles
  fingerprint      text not null,                -- SHA-256 de la ligne JSONL d'origine SANS le champ score (D-38)
  release          text not null                 -- release où l'entrée a été écrite pour la dernière fois (ex. '2026-48')
);
create index on app.anime_dataset_entries (year, season);
create index on app.anime_dataset_entries (type);
create index on app.anime_dataset_entries (status);
create index on app.anime_dataset_entries using gin (tags);                          -- filtres, candidats des recos
create index on app.anime_dataset_entries using gin (app.normalize_array(studios));  -- filtre studio

-- score du socle, séparé de l'entrée car il change chaque semaine (D-38)
create table app.anime_dataset_scores (
  work_id uuid primary key references app.anime_dataset_entries(work_id) on delete cascade,
  score   numeric(4,2) not null      -- score.arithmeticGeometricMean arrondi à 2 décimales (bornes 1–10)
);
create index on app.anime_dataset_scores (score desc);
```
- **Score** : `score` est un objet `{arithmeticGeometricMean, arithmeticMean, median}`. Il **n'est pas documenté** dans le schéma JSON de cedya77, qui ne donne que `scoreRange` (1–10) dans la ligne de métadonnées, et il manque pour environ 25 % des entrées. On garde la moyenne arithmético-géométrique arrondie. Une entrée sans score n'a pas de ligne dans `anime_dataset_scores`. L'import doit supporter la disparition du champ.
- **`episodes = 0`** signifie « total inconnu » (705 entrées, dont 389 `UPCOMING`) : la valeur reste telle quelle (ADR-016). Le **domaine** la traite comme une absence de total : pas de borne de progression (2.1), pas d'affichage « 0 épisode ».
- **Images par défaut** : quand le socle n'a pas d'image, `picture_url` et `thumbnail_url` pointent vers une image par défaut. Les URL connues sont listées en 7.6 ; le front les remplace par notre propre visuel.
- Les relations du socle sont des **URLs** sans type : elles sont résolues vers des œuvres via `external_ids`, par la même table de motifs que `sources`. Le **type** de relation (suite, préquelle…) vient de Jikan quand il est en cache ; sinon « œuvre liée ».
- **Budget d'espace** (V-01, mesuré sur 4 imports réels) : environ 212 Mo en régime établi et 323 Mo au pic d'un import, en local. Cela fait environ 245–265 Mo et 355–375 Mo sur Supabase, pour un quota de 500 Mo. La taille de la base est notée à chaque import dans `job_runs` (6.5).

**Tables de travail de l'import (D-29)** — `unlogged`, vidées au début et à la fin de chaque import, écrites uniquement par `app_import` :
```sql
create unlogged table app.anime_dataset_load_entries (
  line_no     int primary key,
  sources     text[] not null,       -- URLs d'origine, telles quelles
  source_ids  text[] not null,       -- mêmes sources converties en 'source:valeur' (ex. 'mal:5114', 'anidb:6107')
  mal_ids     text[] not null,       -- identifiants MAL de la ligne (souvent 0 ou 1, parfois 2 : règle de scission, 6.5)
  fingerprint text not null,         -- sans le champ score (D-38)
  payload     jsonb not null         -- ligne JSONL d'origine
);
create index on app.anime_dataset_load_entries using gin (source_ids);
create unlogged table app.anime_dataset_load_dead (
  source    text not null,           -- déduite du nom du fichier « dead entries » (table ci-dessous)
  raw       text not null,           -- identifiant tel que fourni (chaîne, ex. '10002')
  source_id text not null,           -- source || ':' || raw
  primary key (source, raw)          -- raw seul n'est pas unique : le même identifiant peut être mort chez plusieurs fournisseurs
);
```
- La conversion URL → `source:valeur` se fait au chargement, par la **table de motifs d'URL** de V-01 (`docs/verifications/V-01.md` § 5). Elle couvre les 10 fournisseurs du socle et 100 % des URL de `sources` et de `relatedAnime` de la release `2026-47`. Les motifs sont **ancrés** :

| `source` | Motif |
|---|---|
| `mal` | `^https://myanimelist\.net/anime/(\d+)$` |
| `anilist` | `^https://anilist\.co/anime/(\d+)$` |
| `anidb` | `^https://anidb\.net/anime/(\d+)$` |
| `kitsu` | `^https://kitsu\.app/anime/(\d+)$` |
| `anime_planet` | `^https://anime-planet\.com/anime/([a-z0-9-]+)$` (slug, et non un nombre) |
| `anisearch` | `^https://anisearch\.com/anime/(\d+)$` |
| `livechart` | `^https://livechart\.me/anime/(\d+)$` |
| `simkl` | `^https://simkl\.com/anime/(\d+)$` |
| `ann` | `^https://animenewsnetwork\.com/encyclopedia/anime\.php\?id=(\d+)$` (identifiant dans la query string) |
| `animecountdown` | `^https://animecountdown\.com/(\d+)$` |

- Une URL qui ne correspond à aucun motif (par exemple un fournisseur qui change de domaine) est **comptée et signalée** dans `job_runs`, jamais ignorée en silence (6.5). Les identifiants `dataset` de `external_ids` sont stockés sous la même forme (`source`, `value`), ce qui permet le rattachement par égalité (6.5).
- **Dead entries** : il y a un fichier par fournisseur, `<fournisseur>-minified.json`, à la racine de la release. L'objet a la forme `{"$schema", "license", "repository", "lastUpdate", "deadEntries": ["10002", …]}`, où `deadEntries` contient des identifiants nus. Seuls 5 fournisseurs en publient : `anidb-` → `anidb`, `anilist-` → `anilist`, `animenewsnetwork-` → `ann`, `kitsu-` → `kitsu`, `myanimelist-` → `mal`. D'après le schéma cedya77, un identifiant y figure s'il n'existe plus **ou** s'il mène à un contenu adulte non public.
- Les tables de travail pleines pèsent environ 100 Mo (`load_entries` 78 Mo, `load_dead` 23 Mo). Le pic mesuré par V-01 tient dans les 500 Mo de l'offre gratuite (D-38).

**Index de recherche (dérivé, reconstruit par l'import)** :
```sql
create table app.anime_title_search (
  work_id         uuid not null references app.works(id) on delete cascade,
  title           text not null,
  title_norm      text not null,      -- app.normalize(title)
  is_default      boolean not null,
  primary key (work_id, title_norm)
);
create index anime_title_trgm on app.anime_title_search using gin (title_norm gin_trgm_ops);
create index anime_title_fts  on app.anime_title_search using gin (to_tsvector('simple', title_norm));
```
- Reconstruit **uniquement pour les œuvres ajoutées ou modifiées** par l'import (et supprimé pour les œuvres retirées ou fusionnées).
- Le titre par défaut est inséré **en premier** (`is_default = true`), puis les synonymes avec `on conflict do nothing`. Après `app.normalize`, environ 19 000 synonymes se confondent avec un autre titre de la même œuvre (accents, casse) : la clé `(work_id, title_norm)` les absorbe, et `is_default` reste sur le titre.

**Tags (nos ajouts)** :
```sql
create table app.tag_classifications (
  source    text not null check (source in ('anime_dataset','mangadex')),  -- 'anime_dataset' seul au MVP (T-313)
  tag       text not null,            -- tel quel dans la source
  category  text not null check (category in ('genre','theme','demographic','format','other')),
  adult     text check (adult in ('erotica','pornographic')),
  label_fr  text, label_en text,      -- libellés du groupe (T-313)
  group_key text,                     -- clé du groupe du tag (T-313) ; null = tag hors de la liste des libellés
  hidden    boolean not null default false,  -- tag de structure : absent de GET /tags et des fiches (T-313)
  exclude_only boolean not null default false, -- proposé seulement en exclusion, ignoré dans genres (T-313)
  primary key (source, tag)
);
create index on app.tag_classifications (source, group_key);
create table app.tag_frequencies (     -- fréquence documentaire pour le TF-IDF des recos (ADR-019)
  source text not null, tag text not null, work_count int not null,
  primary key (source, tag)
);
create table app.tag_corpus (          -- taille du corpus N par source (D-35), recalculée par l'import
  source text primary key, work_count int not null
);
```
- Au MVP, seules les lignes `anime_dataset` de `tag_frequencies` et `tag_corpus` sont alimentées ; les tags manga n'ont pas d'IDF (D-35).
- **Classification et libellés des tags du socle** (T-313) : la liste versionnée `apps/jobs/data/tag-labels.json` (version, date, release du socle, seuil mesuré, puis `groups` et `tags`) est la seule source de `category`, `label_fr`, `label_en`, `group_key` et `hidden`. Chaque tag brut de la liste a un groupe (`group`) ou `hidden: true`. Un groupe porte sa clé (en anglais, alignée sur le nom du tag MangaDex de même sens : `sci-fi`, `magical girls`, `school life`…), sa catégorie et ses libellés. Un tag sans doublon forme son propre groupe, de clé égale au tag. Seuil de la liste : tags portés par au moins **1 % des œuvres actives** (`tag_frequencies` / `tag_corpus`). Mesuré sur la recette le 19/12/2026 (release `2026-50`, 37 048 œuvres actives) : 371 œuvres au moins, **300 tags** sur 3 045, soit 218 groupes visibles (22 genres, 4 démographies, 23 formats, 166 thèmes, 3 autres) et 32 tags masqués (nœuds parents de la hiérarchie AniDB : `japanese production`, `present`, `place`, `time`…). Un tag hors de la liste garde `group_key` nul, la catégorie `other` et aucun libellé.
- La classification adulte reste portée par le **tag brut**, quel que soit son groupe : `adult-tags.json` et `tag-labels.json` écrivent des colonnes distinctes de la même ligne.
- **Tags MangaDex** : aucune ligne `mangadex` au MVP (correction T-313 : le schéma les prévoyait par identifiant de tag). Les 77 tags viennent de `GET /manga/tag` (cache de l'API, 4.5) : catégorie depuis leur `group` (`genre` → `genre`, `theme` → `theme`, `format` → `format`, `content` → `other`), libellé anglais de MangaDex, libellé français de `apps/api/src/catalog/data/mangadex-tag-labels.json` (clé = nom anglais normalisé, `normalizeTag`). `exclude_only: true` (MangaDex : `loli`, `shota`) réserve un tag au menu « Exclure » (4.3). Le même champ facultatif existe sur les groupes de `tag-labels.json` (aucun au MVP). Voir 4.3, `GET /tags`.

**Classement adulte du socle (D-39, V-02)** :
```sql
create table app.adult_overrides (     -- corrections par œuvre de la liste versionnée (work_overrides)
  source         text not null,        -- 'mal' au MVP ; même vocabulaire que external_ids.source
  value          text not null,        -- identifiant dans la source
  classification text check (classification in ('erotica','pornographic')),  -- null = non marqué
  rule           text not null,        -- règle de V-02 qui l'a produite : R3, R4, R5 ou M
  note           text not null,
  primary key (source, value)
);
```
- La **liste versionnée** `apps/jobs/data/adult-tags.json` (issue de V-02) est la seule source des classements adultes : à chaque import, elle remplace les colonnes `adult` de `tag_classifications` (source `anime_dataset`) et le contenu de `adult_overrides`. Sa version est notée dans `job_runs`.
- Au MVP, seuls deux tags sont classés : `hentai` → `pornographic`, `erotica` → `erotica`. Les autres tags « adultes » du socle (`pornography`, `adult audience only`, `borderline porn`…) sont écartés : trop bruités au regard du classement MAL (V-02 § 4).
- **Aucune ligne `mangadex`** (T-313) : MangaDex n'a pas de tag érotique ou pornographique, son classement vient de `contentRating` (V-02 § 5).
- Une correction s'applique par `external_ids` (`source`, `value`, `media_type = 'anime'`) ; une valeur qui ne correspond à aucune œuvre est comptée dans `job_runs` (`unmatched_overrides`). Deux corrections qui atteignent la même œuvre : la plus stricte l'emporte (`pornographic` > `erotica` > non marqué, T-303).
- Un tag de la liste adulte absent de `tag_classifications` y est ajouté avec la catégorie `other` et sans groupe, tant que `tag-labels.json` ne le classe pas.

**Manga minimal durable (SRC-03, ADR-015)** :
```sql
create table app.manga_snapshots (
  work_id         uuid primary key references app.works(id),
  mangadex_id     uuid not null unique,
  default_title   text not null,
  titles          jsonb not null default '{}',   -- {"en": "...", "fr": "..."}
  cover_file      text,                          -- fileName MangaDex de la couverture (relation cover_art) ; URL relais construite à la lecture (D-45)
  tags            text[] not null default '{}',  -- identifiants de tags MangaDex
  chapter_count   int,
  status          text,                          -- ongoing, completed, hiatus, cancelled
  demographic     text,
  year            int,
  mangadex_rating numeric(4,2),                  -- statistics.rating.bayesian (GET /statistics/manga), arrondie (V-07)
  refreshed_at    timestamptz not null
);
create index on app.manga_snapshots using gin (tags);
```

**Identifiants externes** :
```sql
create table app.external_ids (
  work_id    uuid not null references app.works(id) on delete cascade,
  media_type text not null references app.media_types(code),   -- les id MAL anime et manga se chevauchent
  source     text not null check (source in ('mal','anilist','anidb','kitsu','anime_planet','anisearch',
                  'livechart','simkl','ann','animecountdown','mangadex','mangaupdates','wikidata')),
  value      text not null,             -- TMDB n'est plus ici : table anime_tmdb_links (D-41)
  origin     text not null check (origin in ('dataset','mangadex','import','search','manual')),
  verified   boolean not null default true,
  created_at timestamptz not null default now(),
  unique (media_type, source, value)
);
create index on app.external_ids (work_id);
```

**Correspondance anime → TMDB (D-41, V-03)** : une ligne par œuvre. TMDB regroupe les saisons sous une seule série, donc plusieurs œuvres peuvent pointer vers la même fiche TMDB, d'où un index **non unique**.
```sql
create table app.anime_tmdb_links (
  work_id         uuid primary key references app.works(id) on delete cascade,
  tmdb_kind       text not null check (tmdb_kind in ('tv','movie')),
  tmdb_id         int  not null,
  tmdb_season     int,                 -- numéro de saison TMDB ; null = série entière, ou film
  tmdb_season_id  int,                 -- identifiant de saison TMDB (Wikidata P12558), converti en numéro au premier usage
  episode_offset  int,                 -- décalage d'épisodes dans la saison (Anime-Lists seulement)
  origin          text not null check (origin in ('manual','wikidata','mapping','search')),
  verified        boolean not null,    -- false pour une correspondance trouvée par recherche, tant qu'elle n'est pas confirmée
  mapping_ref     text,                -- 'wikidata:Q…' ; 'anime-lists:<sha du fichier>' ; null pour search et manual
  checked_at      timestamptz not null,
  tmdb_fetched_at timestamptz,         -- dernière information obtenue de l'API TMDB pour cette ligne (recherche, conversion de saison, revalidation) ; null si rien n'en vient (V-09)
  check (tmdb_kind = 'tv' or (tmdb_season is null and tmdb_season_id is null and episode_offset is null))
);
create index on app.anime_tmdb_links (tmdb_kind, tmdb_id);
```
- **Politiques** (T-301, migration `0005_catalog_security`) :
  - `app_api` lit toutes les lignes, insère, modifie et supprime les lignes `search` (suppression : migration `0007_api_delete_search_links`, T-308), et sur les autres lignes ne change que `tmdb_season` et `tmdb_fetched_at`. Une politique RLS ne peut pas limiter les colonnes selon la ligne : le trigger `guard_api_update` (`app.guard_api_tmdb_link_update`) refuse à `app_api` tout changement d'`origin` et, hors `search`, tout autre changement de colonne.
  - `app_import` lit toutes les lignes, insère des lignes `wikidata` ou `mapping`, peut remplacer une ligne `search` (priorité) mais jamais une ligne `manual`, et ne supprime que des lignes `wikidata` ou `mapping`.
  - `app_jobs` a tous les droits de sa purge, sur toutes les lignes.
- **Priorité** : `manual` > `wikidata` > `mapping` > `search`. Une ligne n'est remplacée que par une origine de rang supérieur, ou par la même origine quand la valeur change. Aucun rôle applicatif n'écrit de ligne `manual` (`app_import` : `wikidata` et `mapping`, `app_api` : `search`) : une correction manuelle s'écrit à la main avec le rôle propriétaire, et l'emporte alors sur toutes les autres origines. Le job supprime une ligne `wikidata` ou `mapping` dont la source ne donne plus rien. Il ne le fait que si cette source a été lue avec succès (6.5, étape 6).
- **`mapping` = Anime-Lists/anime-lists, lu directement, sans licence** (V-03 § 14, § 15). Ces lignes ne sont **jamais republiées** : ni dans `modifications.jsonl`, ni dans un export, ni dans le dépôt. Elles disparaissent en une requête (`delete … where origin = 'mapping'`) si leur retrait est demandé ou si `TMDB_MAPPING_ANIME_LISTS = disabled`.
- **Recherche à la demande** (T-308, V-03 § 7.3) : sans ligne, l'API cherche le titre par défaut du socle avec son année exacte (`first_air_date_year` ou `primary_release_year`, la requête mesurée par V-03). Un candidat est accepté si son nom ou son nom original, normalisé comme dans V-03 (NFKD, ASCII seul, minuscules, lettres et chiffres seuls ; un nom vidé par la normalisation ne correspond à rien), est égal au titre ou à un synonyme normalisé, si son année est à ±1 près et si `original_language = ja`. Endpoint : `movie` pour une œuvre `MOVIE`, `tv` sinon ; l'autre endpoint n'est interrogé que si le premier ne donne **aucun candidat accepté**, et jamais `movie` pour une œuvre `TV`. Sans année, pas de recherche. Le résultat est mémorisé (`search`, `verified = false`, `tmdb_fetched_at` posé) ; un échec reste 7 j dans Redis (`tmdb:match-failure:{workId}`).
- **Film rattaché à la saison 0** (T-308, V-03 § 6.2) : une œuvre `MOVIE`, ou `SPECIAL` d'un épisode, rattachée à `tv:… S0` déclenche une recherche `movie` avec la même règle. La ligne, prioritaire sur `search`, n'est jamais modifiée : le film trouvé est gardé 90 j dans Redis (`tmdb:movie-match:{workId}`), une recherche sans résultat 24 h. Film trouvé : synopsis, bannière et plateformes du film. Sinon : la série, avec « disponibilités de la série ». Chaque cas est journalisé (`tmdb_movie_at_season_0`) pour une correction manuelle.
- **Wikidata** est sous CC0 et ne donne pas de décalage. Le décalage d'Anime-Lists n'est repris que si Anime-Lists désigne la même série et la même saison.
- **Limite de 6 mois des conditions TMDB** (API Terms of Use 1.C, V-09 § 2.1) : un identifiant ou un numéro de saison **obtenu par l'API** est une information tirée de TMDB. `tmdb_fetched_at` est posé par la recherche (lignes `search`), par la conversion `tmdb_season_id` → `tmdb_season` et par chaque revalidation (appel `/tv/{id}` ou `/movie/{id}`).
  - **Revalidation** à la prochaine consultation quand `tmdb_fetched_at` a plus de **5 mois** : l'appel `/tv/{id}` ou `/movie/{id}` (lu par le cache des fiches, 7 j au plus) confirme la ligne (nouvelle date).
  - **Fiche TMDB disparue** (404 sur `/tv/{id}` ou `/movie/{id}`, à la revalidation comme à tout usage, T-308) : une ligne `search` est supprimée, et la consultation suivante peut relancer une recherche. Une ligne `wikidata`, `mapping` ou `manual` est gardée, car sa source fait foi : seule sa conversion de saison est remise à zéro (`tmdb_season` et `tmdb_fetched_at` à `null`, quand `tmdb_season_id` existe). Dans les deux cas, le bloc vaut « disponibilité inconnue », une clé Redis `tmdb:dead-link:{workId}` (24 h) évite tout nouvel appel ou recherche, et le journal de l'API écrit une ligne `tmdb_dead_link` (identifiants du catalogue et de TMDB seulement), à corriger à la main.
  - **Purge quotidienne** (8.2) quand `tmdb_fetched_at` a plus de **6 mois** : ligne `search` supprimée (nouvelle recherche au prochain usage) ; autre ligne : `tmdb_season` et `tmdb_fetched_at` remis à `null` (nouvelle conversion au prochain usage).
  - Les lignes `wikidata`, `mapping` et `manual` n'ont pas de limite pour leur identifiant : il vient d'un tiers ou du site, pas de l'API (V-09 § 2.1).
- Les lignes `works` d'un manga ne sont **jamais supprimées** par les purges (seuls les `manga_snapshots` non référencés le sont), pour que les correspondances MAL → MangaDex restent mémorisées (ADR-017).

**Corrections manuelles (fichier de modifications ODbL, ADR-016)** :
```sql
create table app.catalog_corrections (
  id         bigint generated always as identity primary key,
  work_id    uuid not null references app.works(id),
  field      text not null,
  value      jsonb,
  reason     text not null,
  created_at timestamptz not null default now()
);
```
Le fichier publié sous ODbL (`modifications.jsonl`) est généré à chaque import à partir de `works.state`, `works.content_rating`, `works.merged_into` et `catalog_corrections`.
- Correction manuelle du classement adulte : `field = 'adult'`, `value = {"classification": "erotica" | "pornographic" | null}` (null = non marqué). Elle l'emporte sur `adult_overrides` et sur les tags (D-39).

### 2.5 Comptes et sessions
```sql
create table app.users (
  id                        uuid primary key default gen_random_uuid(),
  display_name              text not null check (char_length(display_name) between 1 and 64),  -- global_name Discord, sinon username, recopié à chaque connexion (ACC-03, V-09)
  created_at                timestamptz not null default now(),
  last_active_at            timestamptz not null default now(),   -- ACC-07
  sync_version              bigint not null default 0,            -- D-07
  tombstones_purged_through bigint not null default 0             -- D-04
);
create index on app.users (last_active_at);

create table app.auth_identities (
  provider   text not null check (provider in ('discord')),
  subject    text not null,                -- identifiant Discord
  user_id    uuid not null references app.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (provider, subject)
);
create index on app.auth_identities (user_id);

create table app.sessions (
  token_hash          bytea primary key,   -- sha256(identifiant du cookie)
  user_id             uuid not null references app.users(id) on delete cascade,
  created_at          timestamptz not null default now(),
  extended_at         timestamptz not null default now(),
  expires_at          timestamptz not null,   -- glissant, 30 j
  absolute_expires_at timestamptz not null,   -- 180 j
  revoked_at          timestamptz
);
create index on app.sessions (user_id);
create index on app.sessions (expires_at);

create table app.devices (
  id             uuid primary key,          -- généré par le navigateur à chaque connexion
  user_id        uuid not null references app.users(id) on delete cascade,
  last_op_number bigint not null default 0, -- idempotence du push
  created_at     timestamptz not null default now(),
  last_seen_at   timestamptz not null default now()
);
create index on app.devices (user_id);
```

### 2.6 Données privées synchronisées
```sql
create table app.list_entries (
  user_id         uuid not null references app.users(id) on delete cascade,
  work_id         uuid not null references app.works(id),
  status          text not null default 'planning'
                  check (status in ('current','completed','paused','dropped','planning','repeating')),
  status_at       timestamptz not null default '1970-01-01Z',
  progress        int  not null default 0 check (progress >= 0),
  progress_at     timestamptz not null default '1970-01-01Z',
  score           smallint check (score between 1 and 10),
  score_at        timestamptz not null default '1970-01-01Z',
  started_on      date,
  started_on_at   timestamptz not null default '1970-01-01Z',
  finished_on     date,
  finished_on_at  timestamptz not null default '1970-01-01Z',
  repeat_count    int  not null default 0 check (repeat_count >= 0),
  repeat_count_at timestamptz not null default '1970-01-01Z',
  is_favorite     boolean not null default false,
  is_favorite_at  timestamptz not null default '1970-01-01Z',
  comment         text check (char_length(comment) <= 2000),
  comment_at      timestamptz not null default '1970-01-01Z',
  deleted_at      timestamptz,                -- dernière suppression retenue (D-05)
  version         bigint not null,            -- = users.sync_version au moment de l'écriture
  updated_at      timestamptz not null default now(),
  primary key (user_id, work_id),
  check (finished_on is null or started_on is null or finished_on >= started_on)
);
create index on app.list_entries (user_id, version);
create index on app.list_entries (work_id);
create index on app.list_entries (deleted_at) where deleted_at is not null;
```
Convention : chaque champ synchronisé `x` a sa colonne `x_at` (horodatage de sa dernière modification retenue, ADR-011).
- **Entrée supprimée** (D-05) : `deleted_at is not null` **et** `deleted_at >= greatest(status_at, progress_at, score_at, started_on_at, finished_on_at, repeat_count_at, is_favorite_at, comment_at)`. Sinon l'entrée est visible. Fonction du domaine `isDeleted(entry)`, utilisée aussi côté client ; colonne générée ou vue SQL pour les requêtes.

```sql
create table app.preferences (
  user_id         uuid primary key references app.users(id) on delete cascade,
  country         char(2),                    -- ISO 3166-1 alpha-2
  country_at      timestamptz not null default '1970-01-01Z',
  show_erotica    boolean not null default false,
  show_erotica_at timestamptz not null default '1970-01-01Z',
  locale          text check (locale in ('fr','en')),
  locale_at       timestamptz not null default '1970-01-01Z',
  theme           text not null default 'dark' check (theme in ('dark','light')),
  theme_at        timestamptz not null default '1970-01-01Z',
  density         text not null default 'cards' check (density in ('cards','compact')),
  density_at      timestamptz not null default '1970-01-01Z',
  version         bigint not null,
  updated_at      timestamptz not null default now()
);

create table app.activity_days (
  user_id      uuid not null references app.users(id) on delete cascade,
  work_id      uuid not null references app.works(id),
  day          date not null,              -- jour LOCAL de l'utilisateur (porté par l'opération)
  units        int  not null default 0 check (units >= 0),   -- épisodes/chapitres ajoutés ce jour
  completed    boolean not null default false,
  final_status text check (final_status in ('current','completed','paused','dropped','planning','repeating')),  -- dernier statut atteint ce jour
  version      bigint not null,
  updated_at   timestamptz not null default now(),
  primary key (user_id, work_id, day)
);
create index on app.activity_days (user_id, version);
```
- Supprimer une entrée **ne supprime pas** son activité ; supprimer le compte supprime tout (cascade).
- Seules les opérations d'origine `user` alimentent `activity_days` (D-16, D-25).

### 2.7 Exploitation
```sql
create table app.job_runs (
  id          bigint generated always as identity primary key,
  job         text not null,     -- 'dataset_import', 'tmdb_mapping', 'cleanup', 'backup', 'job_check'
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  status      text not null default 'running' check (status in ('running','succeeded','failed')),
  counters    jsonb not null default '{}',   -- ex. import : release, added, changed, retired, merged, unchanged,
                                             -- reactivated, scores_updated, unmatched_urls, unknown_image_hosts, db_size_bytes, skipped,
                                             -- adult_list_version, reclassified, unmatched_overrides (6.5)
  error       text
);
create index on app.job_runs (job, started_at desc);

create table app.server_errors (          -- sans donnée personnelle (NFR-RGPD-08)
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  code        text not null,
  route       text not null,              -- gabarit de route, jamais l'URL réelle
  http_status int  not null,
  trace_id    text,
  message     text                        -- message technique filtré
);
create index on app.server_errors (occurred_at);
```

### 2.8 Prévu pour plus tard (non créé au MVP)
```sql
-- REV-01 : migration additive, aucune table existante à modifier
create table app.reviews (
  user_id    uuid not null, work_id uuid not null,
  body       text not null check (char_length(body) between 1 and 10000),
  moderation text not null default 'published' check (moderation in ('published','hidden','removed')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (user_id, work_id),
  foreign key (user_id, work_id) references app.list_entries(user_id, work_id) on delete cascade
);
-- REV-02 : app.reports (id, review, reporter, reason, state, created_at)
```
- Une entrée supprimée garde sa ligne pendant 90 jours (D-04) : à l'arrivée des reviews, la suppression d'une entrée devra **masquer** sa review (`moderation = 'hidden'`) au lieu de compter sur la cascade, qui n'interviendra qu'à la purge.

### 2.9 Row Level Security
```sql
alter table app.list_entries enable row level security;
alter table app.list_entries force row level security;
create policy owner on app.list_entries to app_api
  using (user_id = app.current_app_user())
  with check (user_id = app.current_app_user());
create policy maintenance on app.list_entries to app_jobs using (true) with check (true);
```
- Même schéma pour `preferences`, `activity_days`, `devices`, `sessions`, `auth_identities` ; pour `users`, la condition est `id = app.current_app_user()`.
- **Avant que l'utilisateur soit connu**, l'API passe par deux fonctions `SECURITY DEFINER`, exécutables par `app_api` uniquement :
  - `app.auth_find_or_create_user(provider, subject, display_name) returns uuid` ;
  - `app.auth_resolve_session(token_hash) returns table(user_id uuid, should_extend boolean)`.
- Toute requête sur des données utilisateur s'exécute **dans une transaction** qui commence par `select set_config('app.user_id', $1, true)` (compatible avec le pooler en mode transaction).

### 2.10 Connexions (Drizzle, `packages/db`)
- `packages/db` exporte le schéma, une fabrique de clients et l'adapter du port `Transaction` (avec `set_config`), **sans dépendance à NestJS** (D-30).
- API : driver `postgres` (postgres.js), pooler Supavisor en **mode transaction** (port 6543), qui ne prend en charge ni les requêtes préparées ni le pipelining (D-42, V-04) :
  - **`prepare: false`** ;
  - **`max_pipeline: 1`** : sans cette option, postgres.js envoie plusieurs requêtes à la suite sur une connexion, et elles restent sans réponse dès que les requêtes concurrentes hors transaction dépassent `max` (V-04 § 3.3) ;
  - `max: 5` par instance ; `query_timeout: 10` (secondes, T-106) comme filet si le pooler ne répond plus ;
  - **`ssl: 'require'`** explicite (le pooler accepte aussi les connexions en clair, voir 8.4).
  - Deux clients : `db` (`app_api`) et `jobsDb` (`app_jobs`, uniquement pour `/api/internal/cleanup`, `max: 1`).
- Mise en œuvre (T-106) : `createDbClient({ kind: 'api' | 'jobs' | 'import', url })` ; `ssl` découle de l'hôte de l'URL et n'est pas une option : `'require'` pour toute base qui n'est pas sur la machine (`localhost`, `127.0.0.1`, `host.docker.internal`, hôte de Testcontainers compris), `false` sinon. Même règle pour `migrateDatabase` et `drizzle.config.ts`. Le mot de passe local des rôles n'est posé que sur une base de la machine. Dans le dev container, l'hôte de Testcontainers est `host.docker.internal` grâce à `TESTCONTAINERS_HOST_OVERRIDE`, que `turbo.json` laisse passer (`passThroughEnv`) : sans elle, Testcontainers renvoie l'IP de la passerelle Docker, TLS est exigé et la connexion échoue. Client `import` : `prepare` par défaut, `max` réglable (T-302), pas de `query_timeout`. Adapter du port : `new DrizzleTransaction(db).run(userId, work)`, validé si `work` aboutit, annulé si elle lève une exception.
- Migrations et import du socle (GitHub Actions) : pooler en **mode session** (port 5432), `ssl: 'require'`.
- **TLS de drizzle-kit** (constaté sur la recette, T-106) : quand `dbCredentials` contient une `url`, drizzle-kit 0.31 **ignore `ssl`** et se connecte en clair. Supabase refuse alors la connexion (`ESSLREQUIRED`), et drizzle-kit sort en code 1 sans afficher l'erreur. `drizzle.config.ts` ajoute donc `sslmode=require` à l'URL (`withSslMode`, sauf pour une base de la machine), que postgres.js lit. L'option `dbCredentials: { url, ssl: 'require' }` de V-04 § 7 ne suffit pas. À revoir au passage à drizzle-kit 1.0. La connexion directe Supabase est en IPv6 seulement et échoue depuis les runners GitHub, qui n'ont que l'IPv4 (vérifié, V-04 § 5).
- Utilisateur sur le pooler partagé : `<rôle>.<project-ref>` (ex. `app_api.<project-ref>`). URLs et options par contexte : V-04 § 7.
- **Suivi des migrations** : table par défaut de drizzle-kit, **`drizzle.__drizzle_migrations`**, propriété de `postgres`. Elle ne doit pas être rangée dans `app` : le migrator crée le schéma de sa table de suivi avant d'appliquer les migrations, et la première migration (`CREATE SCHEMA "app"`) échouerait (V-04 § 5.3).
- Limites de l'offre gratuite (Nano) : 200 clients sur le pooler, pool de 15 connexions serveur **par rôle**, 60 connexions Postgres au total.
