# Fixtures des tests de bout en bout

Données inventées (aucune réponse réelle d'une source), lues par la fausse API `e2e/fake-api/server.ts`
que Playwright lance sur le port 4000 avant l'app (T-309, specs D-53).

- `catalog.json` : `anime.<id>.details` (réponse de `GET /api/anime/:id`, `AnimeDetails`),
  `anime.<id>.enrichment` (réponse de `GET /api/anime/:id/enrichment`, `AnimeEnrichment`) et
  `manga.<mangadexId>` (réponse de `GET /api/manga/:mangadexId`, `MangaDetails`, T-310) et
  `tags.<source>` (groupes de `GET /api/tags?source=…`, T-311).
- `GET /api/catalog/search` (T-311) applique la recherche de 4.3 aux fixtures, assez pour la page :
  titre (sous-chaîne), groupes de tags (OU dans un groupe, ET entre groupes, exclusion de tout le
  groupe, manga par nom), format, année, tri par titre ou ordre des fixtures, 24 par page. Seules les
  œuvres `active` non érotiques. La requête `mangadex en panne` rend le bloc manga en
  `SOURCE_UNAVAILABLE`.
- Saisons, classements et populaire (T-312) : œuvres inventées par la fausse API. La saison en cours a
  30 séries TV et 2 films, une autre saison a les fixtures de cette saison (Frieren, automne 2023). Le
  classement anime a 30 œuvres dont 2 films. Les classements manga reprennent les manga des fixtures.
- Studio et auteur (T-321) : `l'ete d/visual 100%` a 30 œuvres inventées, `red studio` est connu mais
  vide, un autre studio a les fixtures qui le citent. Un auteur a les manga des fixtures qui le citent,
  l'auteur `e3f4a5b6-…5a6c` trouve MangaDex en panne (`503`).
- Au démarrage, chaque réponse est validée par les schémas Zod de `@torii/shared`. Une fixture qui ne
  respecte plus le contrat arrête le serveur, donc fait échouer les tests.
- Sans `country`, la fausse API renvoie `country_required`, comme l'API (DISPO-02). Avec un pays, elle
  renvoie les plateformes de la fixture pour ce pays.
- Chaque réponse attend 150 ms : un appel à chaud de l'API sur Vercel, avec de la marge.
- Comme l'API, elle refuse une requête sans `x-proxy-secret` (D-02).

Œuvres :

| Identifiant      | Cas                                                                                     |
| ---------------- | --------------------------------------------------------------------------------------- |
| `0b4a3d4e-…7a01` | fiche complète (Frieren), relations typées, disponibilités, sans bannière (fond flouté) |
| `6f1c2b3a-…3a4b` | suite de Frieren, avec bannière TMDB                                                    |
| `1c2d3e4f-…4e5f` | données partielles : titre seul, enrichissement vide                                    |
| `2d3e4f5a-…5f60` | œuvre fusionnée dans Frieren (`308`)                                                    |
| `3e4f5a6b-…6a7b` | œuvre retirée du catalogue                                                              |
| `4f5a6b7c-…6b7c` | listes longues (UI-12) : 20 tags, 5 producteurs, 7 personnages, 10 membres du staff     |

Manga (par identifiant MangaDex) :

| Identifiant      | Cas                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------- |
| `b0b721ff-…1512` | fiche complète (Frieren), quatre liens officiels dont une clé d'`officialLinks`             |
| `c1d2e3f4-…4e5f` | données partielles : titre seul, aucun lien                                                 |
| `d2e3f4a5-…5f6a` | listes longues (UI-12) : 20 tags, 5 auteurs, résumé en anglais seulement                    |
| `e3f4a5b6-…5a6b` | pas dans `catalog.json` : la fausse API répond `503 SOURCE_UNAVAILABLE` (MangaDex en panne) |

Les couvertures manga passent par la route relais avec une signature inventée : les tests les servent
avec `page.route`, rien ne part vers MangaDex.

Les images (`cdn.myanimelist.net`, `image.tmdb.org`) sont servies par les tests avec `page.route` :
aucune requête ne sort vers Internet.

Les tests avec la vraie API (`SOURCES_MODE=fixtures`, Postgres et Redis) arrivent avec T-513.
