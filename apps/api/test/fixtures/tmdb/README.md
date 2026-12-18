# Fixtures TMDB (T-308)

Réponses réelles de l'**API TMDB v3**, enregistrées le **18/12/2026** pour les tests de l'adaptateur `TmdbSource` et de la correspondance anime → TMDB (`AnimeTmdbLookup`). L'API les sert quand `SOURCES_MODE=fixtures` (CI, NFR-MAINT-02) : une requête sans fixture répond 404, donc « absent ».

- **Source** : `https://api.themoviedb.org/3`, jeton de lecture en en-tête `Authorization: Bearer`, jamais dans l'URL ni dans les fichiers. Une requête toutes les 250 ms.
- **Réenregistrer** : `pnpm --filter @torii/api record-fixtures tmdb`, en local seulement (le script refuse la CI). Il lit `TMDB_API_TOKEN` et `MANGADEX_USER_AGENT` dans le `.env` de la racine. Ne jamais modifier une réponse réelle à la main.
- **Œuvres** : choisies dans les données de V-03 (`docs/verifications/V-03-data/`). Seules quelques œuvres sont gardées, avec des synopsis tronqués : c'est une extraction non substantielle pour les tests.
- **Réduction** :
  - chaque `overview` est **tronqué à 120 caractères**, à toute profondeur (série, saisons, épisodes) ;
  - les épisodes d'une saison sont limités à **2** ;
  - les résultats de recherche sont limités à **3** ;
  - les disponibilités ne gardent que **FR, US et JP**.
  - Rien d'autre n'est modifié.
- **Métadonnées seulement** : aucune image n'a été téléchargée.
- Chaque fichier commence par une clé `_fixture` : requête exacte, statut, date et réduction. Ce n'est pas un champ de l'API : l'adaptateur l'ignore.
- **Fichiers synthétiques** (`synthetic-*.json`) : seuls les cas d'erreur, qu'on ne peut pas enregistrer sans les provoquer. Leur corps suit la forme documentée par TMDB (`success`, `status_code`, `status_message`). Ils visent des identifiants qui n'existent pas.

| Fichier                                                                                       | Requête                                                     | Usage                                                                                                                 |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `tv-1429-fr.json`                                                                             | `/tv/1429?language=fr-FR`                                   | L'Attaque des Titans : synopsis français, bannière, `seasons[]` (id 98013 → saison 3, conversion de `tmdb_season_id`) |
| `tv-1429-season-3-fr.json`, `tv-1429-season-3-en.json`                                        | `/tv/1429/season/3?language=fr-FR` et `en-US`               | synopsis de la saison 3 dans les deux langues (LANG-03 CA1)                                                           |
| `tv-1429-watch-providers.json`                                                                | `/tv/1429/watch/providers`                                  | plateformes de la série (FR, US, JP)                                                                                  |
| `tv-1429-season-3-watch-providers.json`                                                       | `/tv/1429/season/3/watch/providers`                         | plateformes de la saison, plus courtes que celles de la série (sans Disney Plus en France)                            |
| `tv-45790-fr.json`, `tv-45790-watch-providers.json`                                           | `/tv/45790?language=fr-FR`, `/tv/45790/watch/providers`     | JoJo's Bizarre Adventure : la série a des plateformes en France                                                       |
| `tv-45790-season-6-watch-providers.json`                                                      | `/tv/45790/season/6/watch/providers`                        | Steel Ball Run : saison sans plateforme en France → « disponibilités de la série » (DISPO-01 CA4)                     |
| `tv-24835-fr.json`, `tv-24835-watch-providers.json`, `tv-24835-season-2-watch-providers.json` | `/tv/24835…`                                                | Clannad : aucune offre en France                                                                                      |
| `search-tv-usagi-drop.json`                                                                   | `/search/tv?query=Usagi+Drop&first_air_date_year=2011`      | recherche TV acceptée (`tv:45213`)                                                                                    |
| `tv-45213-fr.json`, `tv-45213-watch-providers.json`                                           | `/tv/45213…`                                                | Usagi Drop, trouvé par la recherche                                                                                   |
| `search-movie-k-on-movie.json`                                                                | `/search/movie?query=K-On!+Movie&primary_release_year=2011` | film rattaché à la saison 0 : « K-ON! The Movie », accepté par un synonyme                                            |
| `movie-120811-fr.json`, `movie-120811-watch-providers.json`                                   | `/movie/120811…`                                            | K-On! le film : synopsis, bannière, plateformes (aucune en France)                                                    |
| `search-tv-match-shoujo-pv.json`, `search-movie-match-shoujo-pv.json`                         | `/search/{tv,movie}?query=Match+Shoujo+PV&…=2016`           | recherche sans résultat sur les deux endpoints                                                                        |
| `synthetic-error-not-found.json`                                                              | `/tv/999999999?language=fr-FR`                              | **synthétique** : 404 (`status_code` 34), fiche disparue                                                              |
| `synthetic-rate-limited.json`                                                                 | `/tv/999999998?language=fr-FR`                              | **synthétique** : 429 (`status_code` 25), sans `Retry-After` (pause de 10 s)                                          |
