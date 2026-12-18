# Fixtures des tests de bout en bout

Données inventées (aucune réponse réelle d'une source), lues par la fausse API `e2e/fake-api/server.ts`
que Playwright lance sur le port 4000 avant l'app (T-309, specs D-53).

- `catalog.json` : `anime.<id>.details` (réponse de `GET /api/anime/:id`, `AnimeDetails`) et
  `anime.<id>.enrichment` (réponse de `GET /api/anime/:id/enrichment`, `AnimeEnrichment`).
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

Les images (`cdn.myanimelist.net`, `image.tmdb.org`) sont servies par les tests avec `page.route` :
aucune requête ne sort vers Internet.

Les tests avec la vraie API (`SOURCES_MODE=fixtures`, Postgres et Redis) arrivent avec T-513.
