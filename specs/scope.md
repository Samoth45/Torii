> Copie de « perimetre-fonctionnel » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

> Document de recherche initial, antérieur au cahier des charges : en cas d'écart (titres, Wikidata, statuts…), `specs/requirements.md` fait foi.

# Périmètre fonctionnel — Remake AniList (nom à définir)

> Source : session « recherche » du 21–26/11/2026.
> Statuts : **validé** = décidé par l'utilisateur · **à creuser** = dépend d'une recherche (technique ou légale) à mener.
> Lié à : [[sources-de-donnees]] (sources, licences, contraintes) · [[cadre-legal]] (mentions légales, RGPD, hébergement, authentification)

## Contexte et objectifs
- Projet perso dont le but est de progresser en développement assisté par agent IA (Claude Code), en Spec-Driven Development, et sur des technos peu maîtrisées (même si elles sont « overkill »).
- Vitrine pour le CV et le GitHub (profil visé : développeur fullstack).
- L'app sera **déployée et publique**. Elle est **non commerciale** : aucune pub, aucun service payant, des dons éventuels pour couvrir serveur et domaine.
- Priorité : un premier produit qui fonctionne vite, puis des ajouts par briques.

## Types de médias
- **Validé** : MVP = **anime + manga** seulement.
- **Plus tard** : light novels, manhwa/webtoons, donghua. Le modèle de données doit permettre de les ajouter sans refonte.

## Périmètre MVP (validé)

### Catalogue
- Fiches anime et manga, studios, relations entre œuvres (suite, spin-off, adaptation), genres et tags.
- **Personnages et staff : en partiel, non bloquants.** Les sources ouvertes en contiennent peu ; ils viennent de compléments optionnels (Jikan, Wikidata). Une fiche doit rester complète et utilisable sans eux.
- Les fiches doivent tolérer des **données partielles** en général.

### Découverte et recommandations
- Recherche avec filtres, saisons, classements, tendances.
- **Recommandations personnalisées** basées sur la liste et les notes de l'utilisateur. Elles s'appuient sur nos propres données et sur les métadonnées ouvertes, pas sur les données communautaires d'AniList ou de MAL.

### Listes perso
- Statuts (en cours, terminé, en pause, abandonné, prévu, revu), progression par épisode ou chapitre, note, dates, rewatch/reread, favoris.

### Stats
- Temps passé (la durée des épisodes est disponible dans le socle anime), répartition par genre, évolution dans le temps.

### Où regarder / lire
- **Anime — Où regarder** : plateformes légales **selon le pays de l'utilisateur** (TMDB *watch providers*, attribution à JustWatch).
- **Manga — Où lire** : **liens officiels non localisés** (version anglaise officielle, raws officiels, BookWalker, Amazon, eBookJapan, CDJapan…), via MangaDex.

### Import / export des listes
- **Validé** : import par **fichier XML au format MAL**, depuis MAL ou depuis AniList via un outil tiers qui génère ce format.
- Pas d'appel à l'API AniList (clause « service concurrent »).
- **Validé** : **export** de sa liste dans un fichier (JSON), réimportable. Il est surtout utile pour sauvegarder les données d'un invité, et il couvre aussi le droit d'accès et de portabilité RGPD.
- **À creuser** : correspondance des identifiants manga MAL → MangaDex.
- Repli possible : un onboarding où l'utilisateur note un échantillon de titres connus.

### Comptes, mode invité et local-first (validé)
- **Architecture local-first partout** : l'app écrit toujours d'abord dans le navigateur. Avoir un compte ajoute la **synchronisation** avec le serveur. Invité et compte partagent donc la même logique de stockage. C'est aussi la base du mode hors-ligne de la future PWA.
- **Authentification** : via un **fournisseur OAuth** (Discord en priorité, avec le scope minimal `identify` : pas d'e-mail ni de mot de passe stockés). Autres fournisseurs ou passkeys à explorer côté architecture. Détails dans [[cadre-legal]].
- **Invité** : l'app est utilisable entièrement. Les données restent dans le navigateur, sur un seul poste, et rien n'est enregistré côté serveur.
  - **Avertissement visible** sur le risque de perte (vidage du navigateur, navigation privée), avec le bouton **export**.
- **Inscription** : les données locales sont transférées vers le nouveau compte.
- **Connexion à un compte existant alors que des données locales existent** : **fusion automatique**. Si une œuvre est présente des deux côtés, la modification la plus récente gagne.
- **Recos en mode invité** : **calcul serveur anonyme**. Le navigateur envoie sa liste, le serveur calcule et ne stocke ni ne logge rien.
- **Suppression de compte** : bouton « supprimer mon compte » qui efface tout. **Suppression automatique après 2 ans d'inactivité.**
- **Sécurité (exigences)** :
  - le serveur **revalide chaque opération de synchronisation** : autorisation (uniquement ses propres entrées), schéma, règles métier (note dans la plage, progression ≤ nombre d'épisodes ou de chapitres, statut valide, œuvre existante), limites de taille et de débit ;
  - **horodatages corrigés ou attribués par le serveur**, pour qu'un client ne puisse pas antidater ou postdater une modification et gagner toujours la fusion ;
  - **jeton de session en cookie HttpOnly**, jamais stocké en local ;
  - **vidage des données locales à la déconnexion** ;
  - le local-first est **réservé aux données privées** (liste, notes, progression). Tout ce qui est public ou touche aux autres utilisateurs (reviews, social) passe directement par le serveur.

### Internationalisation
- Interface en **français et anglais** (i18n : techno à découvrir).
- Titres : titre dans la langue de l'interface **+ toujours le romaji**.

### Pages légales et attributions
- Mentions légales (avec le nom de l'éditeur), politique de confidentialité, CGU, **sources et attributions**. Détails dans [[cadre-legal]].
- **Pas de bandeau cookies** : uniquement des traceurs exemptés, et aucune mesure d'audience au MVP.

## Plus tard (validé)
- **Suivi** : planning de diffusion, notifications. Important mais pas indispensable.
- **Social** : profils publics, follow, fil d'activité, forum.
  - **Reviews** : commentaire public attaché à la note d'une œuvre. Elles arrivent avec le social, mais **le modèle de données doit les prévoir dès le MVP**. Elles impliquent signalement et modération (voir [[cadre-legal]]).
  - Listes partagées et watch parties, après le social.
- **« Où lire » par pays** (manga).
- Personnages et staff complets, si une source le permet.
- Suivi des sorties manga / LN en volumes physiques.
- Stats avancées (bilan annuel, comparaison entre amis).
- Mesure d'audience (solution exemptée de consentement), si l'app prend de l'ampleur.
- PWA / app mobile (le local-first prépare le hors-ligne).
- Recherche en langage naturel (phase « innovation », une fois le reste terminé).

## Exclu (pour l'instant)
- **API publique** pour les développeurs tiers : on ne redistribue pas des données d'API tierces.
- **Lecture de chapitres** : jamais. On n'utilise que les métadonnées MangaDex, sans aucun lien vers les scantrads.
- Publicité et services payants.

## Points à creuser (pour l'architecture)
1. **Correspondance des identifiants** : manga MAL → MangaDex (import) ; anime → TMDB (« Où regarder ») : Wikidata, puis Anime-Lists/anime-lists, puis recherche vérifiée (V-03, specs D-41).
2. **Synchronisation multi-appareils** pour les comptes : stratégie de fusion fine (par entrée ou par champ) et choix de la techno local-first.
3. **Authentification** : un ou plusieurs fournisseurs OAuth, passkeys.
4. **Bases de données** : Supabase et/ou MongoDB (chaque fournisseur est un sous-traitant de plus à déclarer).
5. Les vérifications techniques sur les sources et l'hébergement sont listées dans [[sources-de-donnees]] et [[cadre-legal]].
