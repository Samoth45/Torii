# Fixtures Jikan (V-08)

Réponses réelles de **Tenrai API**, l'instance au contrat Jikan v4 recommandée par V-08 (`docs/verifications/V-08.md`). Elles ont été enregistrées le **03/12/2026** (entre 21 h 37 et 21 h 40 UTC) pour les tests de l'adaptateur `AnimeEnrichmentSource`. T-307 les a déplacées ici depuis `docs/verifications/fixtures/jikan/`. Les tests de l'adaptateur les lisent, et l'API les sert quand `SOURCES_MODE=fixtures` (CI, NFR-MAINT-02) : une requête sans fixture répond 404, donc « absent ».

- **Source** : `https://api.tenrai.org/v1` (spec OpenAPI v1.0.47), sans clé, en-tête `User-Agent: Torii-dev/0.1`, une requête toutes les 1,1 s au plus, sans parallélisme.
- **Production** : `docs/verifications/scripts/V-08/v08_fetch.py` pour les appels, puis `v08_fixtures.py` pour la réduction.
- **Réenregistrer** : `pnpm --filter @torii/api record-fixtures jikan`, en local seulement (le script refuse la CI). Il appelle Tenrai avec `MANGADEX_USER_AGENT` comme `User-Agent`, une requête toutes les 1,1 s, et applique la même réduction. Ne jamais modifier une réponse à la main.
- **Correspondance** : `_fixture.request` (avec ou sans le préfixe `GET `) est comparée à la requête de l'adaptateur sur l'hôte, le chemin et les paramètres. En mode `fixtures`, l'adaptateur vise toujours `https://api.tenrai.org/v1`.
- **Réduction** :
  - `synopsis` et `background` sont **tronqués à 120 caractères** ;
  - les relations sont limitées à **4 groupes de 2 entrées** ;
  - les personnages sont limités à **3**, avec 2 doubleurs chacun ;
  - le staff est limité à **3 personnes**.
  - Rien d'autre n'est modifié, en particulier les champs propres à Tenrai (`moreinfo`, `favorites`, `images` et `media_type` dans les relations), que l'adaptateur doit ignorer.
- **Métadonnées seulement** : aucune image n'a été téléchargée.
- Chaque fichier commence par une clé `_fixture` : requête exacte, statut, date, en-têtes utiles (`cache-control`, `etag`, `content-type`) et réduction appliquée. Ce n'est pas un champ de l'API : l'adaptateur doit l'ignorer.
- **Aucune réponse 429 enregistrée** : aucun dépassement n'est survenu, et aucun n'a été provoqué. Forme documentée : statut `429`, en-tête `Retry-After`, corps `{status, type: "RateLimitException", message, error, path}` (`https://api.tenrai.org/llms.txt`).

| Fichier                              | Requête                                                | Usage                                                                                                                                                                                                                                         |
| ------------------------------------ | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `anime-full.json`                    | `GET https://api.tenrai.org/v1/anime/16498/full`       | fiche complète : `titles[]` avec `English` (« Attack on Titan ») et **`French`** (« L'Attaque des Titans »), synopsis, `rating` `R - 17+ (violence & profanity)`, genres, relations typées (`Sequel`, `Adaptation`, `Side Story`, `Spin-Off`) |
| `anime-full-default-is-english.json` | `GET https://api.tenrai.org/v1/anime/1535/full`        | titre par défaut identique au titre anglais (« Death Note »), **pas de titre français** (LANG-02 CA2)                                                                                                                                         |
| `anime-full-r-plus.json`             | `GET https://api.tenrai.org/v1/anime/11617/full`       | `rating` `R+ - Mild Nudity`, `Ecchi` dans `genres`, `explicit_genres` vide (ADR-018)                                                                                                                                                          |
| `anime-relations.json`               | `GET https://api.tenrai.org/v1/anime/16498/relations`  | même contenu que `relations` dans `/full` (l'adaptateur n'appelle pas cette route)                                                                                                                                                            |
| `anime-characters.json`              | `GET https://api.tenrai.org/v1/anime/52991/characters` | personnages (`character`, `role`, `voice_actors[]`)                                                                                                                                                                                           |
| `anime-staff.json`                   | `GET https://api.tenrai.org/v1/anime/52991/staff`      | staff (`person`, `positions[]`)                                                                                                                                                                                                               |
| `error-not-found.json`               | `GET https://api.tenrai.org/v1/anime/999999999/full`   | **404** `ResourceNotFoundException` : forme de l'erreur                                                                                                                                                                                       |
