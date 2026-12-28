> Copie de « specs-techniques, section 0.2 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

# Glossaire métier (FR → code)

| Français (cahier, interface) | Code | Remarque |
|---|---|---|
| œuvre | `work` / table `works` | anime ou manga |
| type de média | `media type` / `media_types`, colonne `media_type` | `anime`, `manga` |
| unité de progression | `unit` | `episode`, `chapter`, `volume` |
| socle anime | `anime dataset` / tables `anime_dataset_*` | copie du fork cedya77 |
| titre par défaut | `default_title` | |
| synonyme | `synonym` | |
| identifiant externe | `external id` / `external_ids` | |
| classement de contenu | `content_rating` | `safe`, `suggestive`, `erotica` (vocabulaire MangaDex) |
| état d'une œuvre | `state` | `active`, `retired` (retirée), `merged` (fusionnée), `excluded` (exclue) |
| saison | `season` | `winter`, `spring`, `summer`, `fall`, avec l'année : trimestres du calendrier en UTC (T-312) |
| classement (des œuvres) | `ranking` / `rank` | rang d'une œuvre par score ou note, sans rapport avec `content_rating` (T-312) |
| œuvre classable | `rankable` | D-54 |
| populaire | `popular` | DISC-06 |
| manga minimal | `manga snapshot` / `manga_snapshots` | SRC-03 |
| entrée de liste | `list entry` / `list_entries` | |
| statut | `status` | `current` (en cours), `completed` (terminé), `paused` (en pause), `dropped` (abandonné), `planning` (prévu), `repeating` (en revisionnage / en relecture) — mêmes noms que les tokens `status-*` du design system |
| taille du corpus de tags | `tag_corpus` | nombre d'œuvres par source, pour l'IDF des recos (D-35) |
| progression | `progress` | |
| note (/10) | `score` | |
| date de début / de fin | `started_on` / `finished_on` | |
| revisionnages / relectures | `repeat_count` | |
| favori | `is_favorite` | |
| commentaire personnel | `comment` | privé (LIST-09) |
| préférences | `preferences` | `country`, `show_erotica`, `locale`, `theme` (`dark`/`light`), `density` (`cards`/`compact`) |
| journal d'activité | `activity` / `activity_days` | une ligne par utilisateur, œuvre et jour |
| utilisateur | `user` / `users` | |
| invité / compte (mode de l'app) | `guest` / `account` | `meta.mode` dans le navigateur (specs 3.2, 5.6) — T-103 |
| état de synchronisation | `syncState` | `synced`, `pending`, `offline`, `error` (specs 5.3, SYNC-02 CA2) |
| identité fournisseur | `auth identity` / `auth_identities` | |
| appareil | `device` / `devices` | |
| opération (de synchro) | `operation` | |
| origine d'une opération | `origin` | `user` (action datée de l'utilisateur), `import` (données déclarées : import MAL ou JSON, onboarding), `migration` (passage invité → compte) — D-25, D-34 |
| curseur | `cursor` | |
| marqueur de suppression | `tombstone` | |
| recommandation | `recommendation` | `forYou`, `sequels`, `reason` |
| import (MAL) | `import` | module `imports` |
| import du socle | `dataset import` | `apps/jobs` (D-30) |
| purges | `cleanup` | |
| disponibilité | `availability` | |
| attribution | `attribution` | |
| couleur d'accent (vermillon) | token `brand` | `brand`, `brand-hover`, `brand-text`, `brand-soft`, `on-brand` — D-27 |
