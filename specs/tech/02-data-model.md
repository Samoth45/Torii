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
| `app_api` | API (requêtes utilisateur) | `SELECT` catalogue ; CRUD tables utilisateur **sous RLS** ; `INSERT/UPDATE` `works` **sous RLS limitée aux manga** (`origin = 'mangadex'`, 2.4), `manga_snapshots`, `external_ids` ; `INSERT` `server_errors` ; `EXECUTE` `app.auth_*` |
| `app_jobs` | API, `/api/internal/cleanup` | suppressions et mises à jour sur les tables utilisateur via des politiques `TO app_jobs` ; `SELECT/DELETE` `manga_snapshots` et `server_errors` ; `INSERT/UPDATE/DELETE` `job_runs` |
| `app_import` | `apps/jobs` via GitHub Actions (import du socle, contrôle) | écriture tables du socle et tables de travail `anime_dataset_load_*`, `works`, `external_ids`, `anime_title_search`, `tag_frequencies`, `tag_corpus`, `job_runs` ; **aucun accès** aux tables utilisateur |
| `app_backup` *(lancement public)* | `pg_dump` depuis le dépôt privé `backups` | lecture seule du schéma `app` |

Aucun rôle n'a `BYPASSRLS`. `REVOKE ALL ON SCHEMA public, app FROM anon, authenticated`.

### 2.3 Fonctions utilitaires
```sql
create function app.normalize(t text) returns text
  language sql immutable parallel safe
  as $$ select lower(public.unaccent('public.unaccent'::regdictionary, t)) $$;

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
  content_rating_source text check (content_rating_source in ('tag','jikan','mangadex','manual')),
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
- Le **pornographique n'est jamais une valeur** : une œuvre pornographique du socle reçoit `state = 'excluded'` (SRC-05) ; un manga pornographique n'est jamais demandé à MangaDex.

**Socle anime (copie non modifiée, ADR-016)** — écrit uniquement par `app_import` :
```sql
create table app.anime_dataset_entries (
  work_id          uuid primary key references app.works(id),
  default_title    text not null,
  type             text,             -- TV, MOVIE, OVA, ONA, SPECIAL, UNKNOWN
  episodes         int,
  status           text,             -- FINISHED, ONGOING, UPCOMING, UNKNOWN
  season           text,             -- WINTER, SPRING, SUMMER, FALL, UNDEFINED
  year             int,
  picture_url      text,
  thumbnail_url    text,
  duration_seconds int,
  score            numeric(5,2),     -- moyenne arithmético-géométrique (à confirmer, V-01)
  sources          text[] not null,  -- URLs des bases d'origine
  fingerprint      text not null,    -- SHA-256 de la ligne JSONL d'origine
  release          text not null     -- release où l'entrée a été écrite pour la dernière fois (ex. '2026-48')
);
create index on app.anime_dataset_entries (year, season);
create index on app.anime_dataset_entries (type);
create index on app.anime_dataset_entries (status);
create index on app.anime_dataset_entries (score desc nulls last);

create table app.anime_dataset_synonyms  (work_id uuid references app.anime_dataset_entries(work_id) on delete cascade, synonym  text not null, primary key (work_id, synonym));
create table app.anime_dataset_tags      (work_id uuid references app.anime_dataset_entries(work_id) on delete cascade, tag      text not null, primary key (work_id, tag));
create table app.anime_dataset_studios   (work_id uuid references app.anime_dataset_entries(work_id) on delete cascade, studio   text not null, primary key (work_id, studio));
create table app.anime_dataset_producers (work_id uuid references app.anime_dataset_entries(work_id) on delete cascade, producer text not null, primary key (work_id, producer));
create table app.anime_dataset_relations (work_id uuid references app.anime_dataset_entries(work_id) on delete cascade, url      text not null, primary key (work_id, url));
create index on app.anime_dataset_tags (tag);
create index on app.anime_dataset_studios (app.normalize(studio));
```
- Les relations du socle sont des **URLs** sans type : elles sont résolues vers des œuvres via `external_ids`. Le **type** de relation (suite, préquelle…) vient de Jikan quand il est en cache ; sinon « œuvre liée ».

**Tables de travail de l'import (D-29)** — `unlogged`, vidées au début et à la fin de chaque import, écrites uniquement par `app_import` :
```sql
create unlogged table app.anime_dataset_load_entries (
  line_no     int primary key,
  sources     text[] not null,       -- URLs d'origine, telles quelles
  source_ids  text[] not null,       -- mêmes sources converties en 'source:valeur' (ex. 'mal:5114', 'anidb:6107')
  mal_id      text,                  -- identifiant MAL s'il existe (règle de scission, 6.5)
  fingerprint text not null,
  payload     jsonb not null         -- ligne JSONL d'origine
);
create index on app.anime_dataset_load_entries using gin (source_ids);
create unlogged table app.anime_dataset_load_dead (
  raw       text primary key,        -- valeur telle que fournie par le fichier « dead entries » (format relevé par V-01)
  source_id text                     -- même valeur convertie en 'source:valeur' quand c'est possible
);
```
- La conversion URL → `source:valeur` se fait au chargement, par une table de motifs d'URL par source (myanimelist.net, anidb.net, kitsu.app…) établie par V-01. Les identifiants `dataset` de `external_ids` sont stockés sous la même forme (`source`, `value`), ce qui permet le rattachement par égalité (6.5).
- Elles doublent temporairement l'espace occupé par le socle pendant l'import : V-01 vérifie que le pic tient dans les 500 Mo de l'offre gratuite.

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
- Reconstruit **uniquement pour les œuvres ajoutées ou modifiées** par l'import (et supprimé pour les œuvres retirées).

**Tags (nos ajouts)** :
```sql
create table app.tag_classifications (
  source    text not null check (source in ('anime_dataset','mangadex')),
  tag       text not null,            -- tel quel dans la source (MangaDex : identifiant du tag)
  category  text not null check (category in ('genre','theme','demographic','format','other')),
  adult     text check (adult in ('erotica','pornographic')),
  label_fr  text, label_en text,
  primary key (source, tag)
);
create table app.tag_frequencies (     -- fréquence documentaire pour le TF-IDF des recos (ADR-019)
  source text not null, tag text not null, work_count int not null,
  primary key (source, tag)
);
create table app.tag_corpus (          -- taille du corpus N par source (D-35), recalculée par l'import
  source text primary key, work_count int not null
);
```
- Au MVP, seules les lignes `anime_dataset` de `tag_frequencies` et `tag_corpus` sont alimentées ; les tags manga n'ont pas d'IDF (D-35).

**Manga minimal durable (SRC-03, ADR-015)** :
```sql
create table app.manga_snapshots (
  work_id         uuid primary key references app.works(id),
  mangadex_id     uuid not null unique,
  default_title   text not null,
  titles          jsonb not null default '{}',   -- {"en": "...", "fr": "..."}
  cover_url       text,
  tags            text[] not null default '{}',  -- identifiants de tags MangaDex
  chapter_count   int,
  status          text,                          -- ongoing, completed, hiatus, cancelled
  demographic     text,
  year            int,
  mangadex_rating numeric(4,2),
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
                  'livechart','simkl','ann','animecountdown','mangadex','mangaupdates','tmdb','wikidata')),
  value      text not null,             -- tmdb : 'tv:1234' ou 'movie:5678'
  origin     text not null check (origin in ('dataset','mangadex','import','mapping','search','manual')),
  verified   boolean not null default true,
  created_at timestamptz not null default now(),
  unique (media_type, source, value)
);
create index on app.external_ids (work_id);
```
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

### 2.5 Comptes et sessions
```sql
create table app.users (
  id                        uuid primary key default gen_random_uuid(),
  display_name              text not null check (char_length(display_name) between 1 and 64),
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
  job         text not null,     -- 'dataset_import', 'cleanup', 'backup', 'job_check'
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  status      text not null default 'running' check (status in ('running','succeeded','failed')),
  counters    jsonb not null default '{}',   -- ex. import : release, added, changed, retired, merged, unchanged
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
- API : driver `postgres` (postgres.js), **`prepare: false`** (Supavisor, mode transaction, port 6543), `max: 5` par instance, TLS. Deux clients : `db` (`app_api`) et `jobsDb` (`app_jobs`, uniquement pour `/api/internal/cleanup`).
- Migrations et import du socle (GitHub Actions) : pooler en **mode session** (port 5432) ; la connexion directe Supabase serait en IPv6 seulement (V-04).
