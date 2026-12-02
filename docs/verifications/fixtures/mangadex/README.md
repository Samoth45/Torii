# Fixtures MangaDex (V-07)

Réponses réelles de l'API MangaDex, enregistrées le **02/12/2026** par V-07 (`docs/verifications/V-07.md`), pour les tests de l'adaptateur. Elles seront déplacées dans `apps/api/test/fixtures/mangadex/` par T-305.

- **Source** : `https://api.mangadex.org` (spec OpenAPI v5.13.1), en-tête `User-Agent: Torii-dev/0.1`, moins de 2 requêtes par seconde.
- **Production** : `scripts/V-07/v07_mangadex.py` (appels) puis `scripts/V-07/v07_fixtures.py` (réduction).
- **Réduction** : les listes gardent **3 œuvres**, mais `total`, `limit` et `offset` restent ceux de la réponse d'origine. Les descriptions et biographies sont **tronquées à 120 caractères**, et seules les langues `en`, `fr`, `ja` et `ja-ro` sont gardées ; pour l'œuvre `pornographic`, elles sont vidées. Les fiches ne gardent que 2 relations `manga`. Rien d'autre n'est modifié.
- **Métadonnées seulement** : aucune image n'a été téléchargée ni conservée. Les `fileName` des couvertures sont ceux de la réponse.
- Chaque fichier commence par une clé `_fixture` : requête exacte, statut, date. Ce n'est pas un champ de l'API, l'adaptateur doit l'ignorer.

| Fichier | Requête (paramètres dans `_fixture.request`) | Usage |
|---|---|---|
| `search-order-rating.json` | `GET /manga?order[rating]=desc&limit=100&contentRating[]=safe&contentRating[]=suggestive&includes[]=cover_art` | classement par note (DISC-05), relation `cover_art` avec `fileName` |
| `search-order-followedCount.json` | `GET /manga?order[followedCount]=desc&limit=100&contentRating[]=safe&contentRating[]=suggestive&includes[]=cover_art` | populaire (DISC-06) |
| `statistics-manga.json` | `GET /statistics/manga?manga[]=…` (3 des 100 identifiants demandés) | note `rating.average` et `rating.bayesian`, `follows` ; la note n'est **pas** dans `GET /manga` |
| `statistics-manga-detail.json` | `GET /statistics/manga/{id}` | même chose, plus `rating.distribution` (nombre de votes par note) |
| `manga-detail.json` | `GET /manga/{id}?includes[]=cover_art&includes[]=author&includes[]=artist` | fiche complète : `links` (`al`, `ap`, `kt`, `mu`, `mal`, `raw`), `officialLinks: null`, `cover_art`, auteurs et artistes |
| `manga-detail-pornographic.json` | `GET /manga/c2c8e42b-b242-4c69-ad99-6b3ce4ad55de?includes[]=cover_art&includes[]=author&includes[]=artist` | **200** avec `contentRating: "pornographic"` : test du rejet par l'adaptateur (D-40, SRC-05 CA3) |
