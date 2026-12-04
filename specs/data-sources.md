> Copie de « sources-de-donnees » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

# Sources de données — recherche et décisions

> Source : session « recherche » des 25–26/11/2026 ; mis à jour après les revues du 28/11/2026.
> Statut global : **stratégie validée** pour l'anime et le manga. Les vérifications techniques restantes sont des tâches du backlog (jalon M0).
> Lié à : [[perimetre-fonctionnel]], [[decisions-architecture]] (ADR-013 à ADR-018). Copié dans le repo en `specs/data-sources.md` par T-100.

## Décisions
- **Validé** : option **B**, soit un socle ouvert en local + un enrichissement par proxy et cache court.
- **Rejeté** : option A (demander une autorisation à AniList). L'utilisateur ne veut pas faire de démarche et craint d'être limité ou copié.
- **Validé** : **Jikan en complément**, jamais comme source principale, derrière un adaptateur désactivable.
- **Validé (à confirmer techniquement, V-01)** : socle anime = **fork cedya77/anime-offline-database**. Le dépôt d'origine manami-project a été archivé le 04/07/2026.
- **Validé** : **MangaDex = source principale du manga**, en proxy + cache. Ses conditions d'usage sont compatibles avec le projet (voir plus bas).
- **Validé** : « Où lire » au MVP = **liens officiels non localisés**. La version par pays passe en « plus tard ».
- **Validé (28/11)** : **Wikidata reporté en « plus tard »** : aucun besoin du MVP ne l'utilise (specs D-33).
- **Validé (29/11, V-03)** : **exception pour la correspondance anime → TMDB**. L'ordre est Wikidata (CC0), puis Anime-Lists/anime-lists (la source de Fribb), lu directement et utilisé **sans licence** (risque jugé faible, conditions de V-03 § 14.4), puis la recherche TMDB vérifiée (specs D-41).
- **Principe d'architecture** : toutes les sources (datasets comme API) passent par des **adaptateurs interchangeables**.
- **Engagements** : aucune pub, aucun service payant. Seuls des **dons éventuels** pour couvrir serveur et domaine.

## Constat principal
Il n'existe aucune source **ouverte, complète et légalement réutilisable** pour un catalogue anime/manga public. Les grandes bases (AniList, MAL, AniDB) interdisent toutes la copie massive. Il faut donc **assembler plusieurs sources** et accepter d'avoir des données moins riches sur certains champs.

## Modèle « proxy + cache » (idée de l'utilisateur)
Le back appelle l'API externe à la demande et ne garde les réponses qu'en cache.

- C'est le bon pattern pour l'**enrichissement**, et pour le manga via MangaDex.
- Il ne règle pas la clause « service concurrent » d'AniList et de MAL, qui porte sur la *nature* de l'app.
- Limites techniques d'un proxy pur : les recos ont besoin de données sur de nombreuses œuvres, les longues listes multiplient les appels, et l'app dépend des quotas de l'API.

## Anime

### Socle local
- **cedya77/anime-offline-database** — https://github.com/cedya77/anime-offline-database
  - Continuation de manami-project (pipeline « modb-app », démarré à partir de la release finale 2026-27).
  - Licence **ODbL 1.0 + DbCL 1.0**. L'attribution doit citer **ce projet et manami-project**.
  - Releases **hebdomadaires** `<année>-<semaine>` + `latest`. Dernière release vue : 2026-47, le 22/11/2026.
  - Sources agrégées : MAL, Anime-Planet, Kitsu, aniSearch, AniList, AniDB, Simkl, AnimeCountdown, ANN, LiveChart. **Pas d'identifiants TMDB.**
  - Champs (**schéma vérifié par V-01**, `docs/verifications/V-01.md`) : sources, titre et synonymes (sans langue), type, épisodes, **durée** (en secondes), statut (FINISHED / ONGOING / **UPCOMING** / UNKNOWN), saison et année, image et miniature, **studios, producteurs**, tags, relations (URL sans type), score agrégé (trois mesures, **non documenté** par cedya77, absent pour environ 25 % des entrées). Aucun indicateur de contenu adulte. Release `2026-47` : 38 519 entrées, 61,4 Mo.
  - « Dead entries » : un fichier par fournisseur (5 sur 10), qui contient des identifiants nus (specs 2.4).
- **Plan B** : athanasso/anime-offline-database (ODbL, hebdomadaire, récent et sans relecture humaine). Les identifiants TMDB qu'il revendique sont une **copie de ceux de Fribb, sans la saison** (V-03 § 2.2). Il ne sert pas pour la correspondance TMDB.
- **Mapping vers TMDB** (vérifié par V-03, ADR-017 amendé, specs D-41) :
  - **Wikidata** (CC0) : identifiants TMDB série `P4983`, film `P4947` et saison `P12558`, relevés par les identifiants MAL, AniList et AniDB. Couvre 48,5 % des populaires, plus 34 œuvres par leur saison, et 17,5 % du hasard. Juste sur les films. Pas de décalage d'épisodes ;
  - **Anime-Lists/anime-lists** (`anime-list-master.xml`, lu directement) : **aucune licence**. Utilisé quand même, car le risque est jugé faible : rien dans le dépôt, jamais republié, désactivable (`TMDB_MAPPING_ANIME_LISTS`), crédité et retiré sur demande (V-03 § 14, § 15). Couvre 99,5 % des populaires et 24 % du hasard. Donne la saison et le décalage d'épisodes. 12,5 % d'erreurs de fiche, surtout des films rattachés à la saison 0 ;
  - **Fribb/anime-lists n'est plus utilisé** : il reprend Anime-Lists (99,2 % de ses valeurs TMDB) et n'ajoute que 71 valeurs trouvées par l'API TMDB (V-03 § 15) ;
  - **recherche TMDB** titre + année avec vérification (règle de V-03 § 7.3) ;
  - **écartés** : athanasso (copie de Fribb), Kometa-Team/Anime-IDs (aucun identifiant TMDB), notseteve/AnimeAggregations (conditions d'AniDB non lues) et les plateformes de streaming (aucune API ouverte ; Anime-Sama est illégal).

### Mise à jour
- **Job planifié hebdomadaire** : téléchargement de `latest`, chargement dans des tables de travail, application des seules différences en une transaction, gestion des entrées supprimées et des fusions (ADR-013, specs 6.5). Retard d'environ une semaine au maximum, souvent déjà en statut UPCOMING.

### Enrichissement (proxy + cache court)
- **TMDB** : synopsis FR/EN, images, « Où regarder » par pays (attribution à JustWatch).
- **Jikan** (optionnel) : titres anglais et français, synopsis anglais, relations typées, personnages, staff. Derrière un adaptateur + feature flag. **L'API publique est arrêtée depuis le 01/10/2026** : l'adaptateur vise le contrat Jikan v4 sur l'instance **Tenrai API** (V-08, ADR-029).
- **Wikidata** (CC0) : plus tard.

## Manga

### Source principale : MangaDex (API, proxy + cache)
- **Conditions d'usage** : l'API est publique et gratuite pour les projets qui :
  1. créditent MangaDex ;
  2. créditent les groupes de scantrad et respectent leurs demandes de retrait, **si le projet permet de lire des chapitres** ;
  3. n'affichent aucune pub et ne vendent aucun service. Les dons sont autorisés. MangaDex juge au cas par cas.
- **Conformité du projet** :
  - crédit MangaDex sur la page d'attributions et sur les fiches ;
  - **aucune lecture de chapitres ni affichage des groupes de scantrad** : on n'utilise ni les endpoints chapitres ni MangaDex@Home, donc la clause 2 ne s'applique pas ;
  - aucune pub ni service payant, dons possibles.
- **Données utilisées** : titres et descriptions multilingues (souvent FR), tags, statut, démographie, relations, couvertures, champ `links` (identifiants AniList, MangaUpdates, Kitsu, Anime-Planet… + liens officiels ; clés retenues pour DISPO-03 en specs 6.3, V-07), note bayésienne et follows (`/statistics/manga`).
- **Points d'attention techniques** :
  - **Filtrer `contentRating` explicitement** (exclure le contenu pornographique, l'érotique seulement si la préférence est activée). Sans paramètre, l'API inclut `erotica` ; `GET /manga/{id}` ne filtre pas du tout : chaque réponse est contrôlée par l'adaptateur (V-02, D-40).
  - Respecter les limites de débit documentées (page « Limitations and Requirements » : environ 5 req/s par IP, `User-Agent` obligatoire et non usurpé, V-02). Elle interdit aussi l'en-tête `Via` et impose de **proxifier les images** (« you MUST proxy ») : vérifié par V-07 (un `Referer` tiers reçoit une image de remplacement), d'où la route relais des couvertures (ADR-018 amendé, D-45). Un 429 vaut pour tout `*.mangadex.org` : pause de 60 s (specs 4.4).
  - Copie massive du catalogue : non traitée par les conditions → rester en proxy + cache, et ne stocker que le minimum pour les œuvres présentes dans les listes de nos utilisateurs.
  - Le catalogue contient des œuvres disponibles uniquement en scantrad : c'est accepté. On n'affiche que les métadonnées et des liens officiels.

### Compléments
- **Jikan** : détails MAL (optionnel).
- **Wikidata** (CC0) : plus tard.
- **MangaUpdates** (API) : crédit obligatoire, à évaluer plus tard.

### Écartés
- **MangaBaka** comme source : titres, couvertures et synopsis sont des données tierces réservées à un usage personnel.

### « Où lire » (validé)
- **MVP** : liens officiels de MangaDex, non localisés (`engtl` = version anglaise officielle, raws, BookWalker, Amazon, eBookJapan, CDJapan).
- **Plus tard** : version par pays. Aucune source trouvée pour l'instant (pas d'équivalent JustWatch pour le manga).

## Import des listes utilisateur
- **MAL** : l'utilisateur exporte sa liste en XML (anime et manga) et l'importe chez nous ; le fichier est lu dans le navigateur et n'est jamais envoyé au serveur.
- **AniList** : export XML au format MAL via des outils tiers, plutôt que par l'API AniList.
- **Anime** : correspondance des identifiants via le socle cedya77.
- **Manga** : **approche décidée (ADR-017)** : recherche MangaDex par le titre du XML, puis vérification que le lien MAL de MangaDex correspond ; correspondance mémorisée définitivement ; échecs → association manuelle. Taux réel à mesurer.

## Conséquences sur le périmètre
- Les fiches doivent tolérer des **données partielles**.
- **Personnages et staff** : via Jikan (optionnel), **non bloquants**.
- **Recommandations** : listes de nos utilisateurs + métadonnées (tags du socle anime, tags MangaDex mis en cache).
- Page **« Sources et attributions »** obligatoire (ODbL cedya77 + manami, TMDB/JustWatch, MyAnimeList via Tenrai API, MangaDex, Wikidata, Anime-Lists et ScudLee/anime-lists).

## À vérifier (tâches du jalon M0)
- Schéma exact du fork cedya77 (V-01).
- Fribb/anime-lists (licence, mapping vers TMDB) : **fait** (V-03).
- Conditions de l'API TMDB : **fait** (V-09 : 6 mois au plus, identifiants tirés de l'API compris ; mention des API Terms of Use ; dons soumis à l'accord écrit de TMDB).
- Limites de débit MangaDex et valeur par défaut de `contentRating` : **fait** (V-02). Tri, liens et images : **fait** (V-07).
- Remplaçant de l'API publique Jikan, ses limites et ses conditions : **fait** (V-08, ADR-029 : Tenrai API).
