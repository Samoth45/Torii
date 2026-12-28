> Copie de « cahier-des-charges » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

# Cahier des charges fonctionnel — Remake AniList (nom à définir)

> Version 1.3 — 28/11/2026
> Entrées : [[perimetre-fonctionnel]], [[sources-de-donnees]], [[cadre-legal]], [[decisions-architecture]] (ADR-001 à ADR-028), [[design-front]].
> Usage : entrée des specs techniques ([[specs-techniques]]) et du découpage en tâches ([[backlog]]) (Spec-Driven Development avec Claude Code). Après la tâche T-100, la copie du repo (`specs/requirements.md`) fait foi.
> Ce document décrit **ce que** l'application doit faire. Les choix techniques sont dans [[decisions-architecture]] ; ils ne sont rappelés ici que comme contraintes (section 5.1).

## Historique
| Version | Date | Changements |
|---|---|---|
| 1.0 | 26/11/2026 | Première version |
| 1.1 | 28/11/2026 | Report des « Impacts à répercuter » des ADR : LANG-02 (titre par défaut), entité Activité au MVP, IO-05 (journal d'activité), PO-06 en « Plus tard », NFR-RGPD-05/06, NFR-MAINT-01, NFR-MAINT-04/05, NFR-OPS (sauvegardes = condition de lancement). Report des décisions front : nouveau domaine UI, PREF-04/05, LIST-09 (commentaire personnel) en MVP. SYNC-04/06 alignées sur ADR-011. Statut des points ouverts et révisables mis à jour. AQ-01 à AQ-17 résolues. PO-02, PO-05 (SYNC-07 CA4), PO-07 résolus. |
| 1.2 | 28/11/2026 | Revue : libellés du statut « en revisionnage / en relecture » (LIST-02) ; SYNC-04 CA4 (suppression et modification concurrentes convergent) ; STAT-04 CA4 (un import ne crée pas d'activité) ; NFR-SEC-03 (limitation par IP réelle du visiteur) ; NFR-MAINT-01 (contrôle par tâche dès le début, contrôle global bloquant au lancement). |
| 1.3 | 28/11/2026 | Seconde revue : Wikidata en « Plus tard » (CTR-TECH-06, LEG-04) ; RECO-04 CA2 (onboarding sans activité) ; SYNC-07 CA4 et PO-05 (export complet) ; UI-02 (libellé toujours présent) ; NFR-RGPD-01 (appareils) ; NFR-RGPD-06 (Sentry à Francfort) ; NFR-MAINT-01 (contrôle par tâche dès que la CI existe). |

---

## 1. Contexte, objectifs, public visé

### 1.1 Contexte
Application web publique de suivi d'anime et de manga, inspirée d'AniList. Projet personnel, **non commercial** : aucune publicité, aucun service payant, des dons éventuels pour couvrir l'hébergement et le domaine, **après accord écrit de TMDB** (ses conditions interdisent de tirer des revenus de ses données et ne parlent pas des dons, V-09 § 3.4). Hébergement sur des **offres 100 % gratuites**.

### 1.2 Objectifs
- **O1 — Apprentissage** : progresser en développement assisté par agent IA (Claude Code), en Spec-Driven Development, et sur des technologies peu maîtrisées.
- **O2 — Portfolio** : servir de vitrine (CV, GitHub) pour un profil de développeur fullstack.
- **O3 — Produit** : livrer vite un premier produit qui fonctionne (MVP), puis l'enrichir par briques.
- **O4 — Conformité** : rester dans les conditions d'usage des sources et dans le cadre légal (LCEN, RGPD, CNIL).

### 1.3 Public visé
- Personnes qui suivent des anime et des manga, francophones et anglophones, **en grande partie sur mobile**.
- Utilisateurs d'AniList ou de MyAnimeList qui veulent importer leur liste.
- Visiteurs sans compte (mode invité complet).
- Recruteurs et développeurs qui consultent le projet (lisibilité du produit et du dépôt).

---

## 2. Périmètre

### 2.1 MVP
| Domaine | Contenu | Exigences |
|---|---|---|
| Catalogue | Fiches anime et manga, studios, auteurs/artistes manga, relations, genres et tags, données partielles tolérées | CAT-01 → CAT-09 |
| Découverte | Recherche, filtres, saisons, classements, tendances | DISC-01 → DISC-07 |
| Recommandations | Recos personnalisées par contenu et par relations (compte et invité) | RECO-01 → RECO-04 |
| Listes | Statuts, progression, note /10, dates, rewatch/reread, favoris (œuvres), commentaire personnel | LIST-01 → LIST-09 |
| Stats | Temps passé, volume lu, répartition par genre, évolution (journal d'activité) | STAT-01 → STAT-04 |
| Disponibilité | Où regarder (anime, par pays), Où lire (manga, non localisé) | DISPO-01 → DISPO-03 |
| Import / export | Import XML MAL, export/réimport JSON (journal d'activité compris) | IO-01 → IO-06 |
| Comptes | OAuth Discord, invité, inscription, suppression, purge 2 ans | ACC-01 → ACC-08 |
| Synchronisation | Local-first, fusion par champ, revalidation serveur, déconnexion | SYNC-01 → SYNC-08 |
| Préférences | Pays, contenu érotique, langue, thème, densité | PREF-01 → PREF-05 |
| Langue | Interface FR/EN, règles d'affichage des titres | LANG-01 → LANG-03 |
| Interface | Thème, navigation, accueil, panneau d'édition, mise en page, mobile d'abord, états d'écran, listes longues | UI-01 → UI-12 |
| Légal | Pages légales, attributions | LEG-01 → LEG-05 |
| Sources | Mise à jour du socle, cache, adaptateurs, filtrage du contenu | SRC-01 → SRC-06 |
| Exploitation | Supervision des jobs, sauvegardes avant lancement public | NFR-OPS-01 → NFR-OPS-03 |

### 2.2 Plus tard
- Reviews (le **modèle de données les prévoit dès le MVP**), signalement, modération — REV-01 → REV-03.
- Social : profils publics, follow, fil d'activité (préparé par le journal d'activité), forum ; puis listes partagées et watch parties — SOC-01 → SOC-03.
- Suivi : planning de diffusion, notifications (un emplacement « Nouveaux épisodes cette semaine » est prévu sur l'accueil) — SUIVI-01, SUIVI-02.
- Recommandations **collaboratives** (listes des autres utilisateurs, PO-06) et par **embeddings** (ADR-019).
- Export au format XML de MAL (ADR-021).
- Wikidata comme source complémentaire (aucun besoin du MVP ne l'utilise, sauf la correspondance anime → TMDB ; specs D-33, D-41).
- Autres types de médias : light novels, manhwa/webtoons, donghua.
- « Où lire » par pays (manga) — DISPO-04.
- Personnages et staff complets (si une source le permet).
- Suivi des sorties manga / LN en volumes physiques.
- Stats avancées : bilan annuel, comparaison entre amis.
- Mesure d'audience exemptée de consentement (si l'app prend de l'ampleur).
- PWA / app mobile et mode hors-ligne complet.
- Recherche en langage naturel.

### 2.3 Exclu
- API publique pour développeurs tiers (pas de redistribution de données d'API tierces).
- Lecture de chapitres, liens vers des scantrads, affichage des groupes de scantrad.
- Appels à l'API AniList (clause « service concurrent »).
- Publicité et services payants.
- Contenu pornographique (exclu au MVP ; voir PO-04).
- Affichage du titre natif (japonais).
- Palette de commandes (seul le raccourci `/` est prévu, UI-04).
- Suivi automatique de la préférence de thème du système (UI-01).

---

## 3. Exigences fonctionnelles

Convention : `ID — titre` · **Priorité** · description · critères d'acceptation (CA).
« Œuvre » désigne un anime ou un manga (et plus tard d'autres types de médias).
Les identifiants sont **stables** : une exigence supprimée garde son identifiant (marquée « retirée »), une nouvelle exigence prend un nouvel identifiant.

### 3.1 CAT — Catalogue

**CAT-01 — Fiche anime** · **MVP**
La fiche d'un anime affiche, quand l'information existe : titres (voir LANG-02), type, nombre d'épisodes, durée d'un épisode, statut (terminé / en cours / à venir), saison et année, image, studios, producteurs, genres et tags, synopsis, relations, score agrégé. Présentation de l'en-tête : UI-09.
- CA1 : Étant donné un anime du socle, quand j'ouvre sa fiche, alors tous les champs disponibles sont affichés et les champs absents sont simplement omis (aucun « null », « undefined » ou bloc vide).
- CA2 : La fiche reste utilisable (ajout à la liste, progression, note) même si l'enrichissement (synopsis, titres localisés, disponibilité) est indisponible.

**CAT-02 — Fiche manga** · **MVP**
La fiche d'un manga affiche, quand l'information existe : titres, description, statut, démographie, genres et tags, couverture, auteurs et artistes, relations, note MangaDex (note bayésienne, celle du classement DISC-05), liens officiels (DISPO-03).
- CA1 : Étant donné un manga MangaDex, quand j'ouvre sa fiche, alors ses auteurs et artistes sont affichés et chacun mène à la liste de ses œuvres (CAT-05).
- CA2 : Aucune liste de chapitres, aucun groupe de scantrad, aucun lien de lecture non officiel. Le nombre total de chapitres d'une œuvre terminée est autorisé.

**CAT-03 — Tolérance aux données partielles** · **MVP**
Toutes les vues (fiche, carte, liste, recherche, stats) acceptent des œuvres auxquelles il manque des champs.
- CA1 : Étant donné une œuvre sans nombre d'épisodes/chapitres connu, quand je l'ajoute à ma liste, alors je peux saisir ma progression sans borne maximale (voir LIST-03).
- CA2 : Étant donné une œuvre sans image, ou dont l'image ne se charge pas, alors une illustration neutre est affichée.

**CAT-04 — Relations entre œuvres** · **MVP**
La fiche liste les œuvres liées avec le type de relation (suite, préquelle, spin-off, adaptation, histoire parallèle, etc.), y compris entre anime et manga quand les sources fournissent le lien.
- CA1 : Quand je clique sur une œuvre liée présente dans le catalogue, alors j'accède à sa fiche.
- CA2 : Une relation vers une œuvre absente du catalogue est affichée sans lien (ou masquée), jamais comme un lien cassé.

**CAT-05 — Pages studio et auteur** · **MVP**
Une page studio liste les anime du studio ; une page auteur/artiste liste les manga auxquels il a contribué.
- CA1 : Quand j'ouvre la page d'un studio, alors je vois ses œuvres du catalogue, triables par année.

**CAT-06 — Genres et tags** · **MVP**
Chaque œuvre porte des genres et des tags, utilisés pour la navigation, les filtres (DISC-02), les recos et les stats.
- CA1 : Quand je clique sur un genre ou un tag, alors j'accède à la recherche filtrée sur celui-ci.

**CAT-07 — Personnages et staff (partiel)** · **MVP (non bloquant)**
Si une source complémentaire activée (SRC-04) les fournit, la fiche affiche personnages et staff.
- CA1 : Étant donné que la source complémentaire est désactivée ou en erreur, quand j'ouvre une fiche, alors la section est absente et le reste de la fiche s'affiche normalement.

**CAT-08 — Attribution sur les fiches** · **MVP**
Chaque fiche indique la provenance des données affichées (ex. « Données : MangaDex », « Disponibilités : JustWatch via TMDB »).
- CA1 : Étant donné une fiche manga, alors un crédit MangaDex visible y figure.

**CAT-09 — Modèle multi-médias** · **MVP**
Le catalogue identifie le type de média de chaque œuvre ; ajouter un nouveau type (light novel, manhwa, donghua) ne doit pas remettre en cause les listes, stats, recos ni l'import/export existants.
- CA1 : (vérifiable en revue de spec) les règles propres à un type (unité de progression : épisode, chapitre…) sont portées par le type de média, pas codées en dur dans les domaines LIST, STAT, IO.

### 3.2 DISC — Découverte

**DISC-01 — Recherche par titre** · **MVP**
Recherche plein texte et approximative sur les titres (titre par défaut et tous les synonymes), séparée ou combinée anime/manga.
- CA1 : Quand je cherche un titre en romaji, en anglais ou en français, alors l'œuvre correspondante apparaît dans les résultats.
- CA2 : Une recherche sans résultat affiche un message explicite.
- CA3 : Une faute de frappe légère (une lettre) retrouve quand même l'œuvre.

**DISC-02 — Filtres** · **MVP**
Filtres combinables : type de média, format, statut, année/saison (anime), genres et tags (inclusion et exclusion), démographie (manga), studio (anime).
- CA1 : Étant donné plusieurs filtres actifs, alors seuls les résultats qui les satisfont tous sont affichés.
- CA2 : Les filtres actifs sont visibles et réinitialisables ; l'état de la recherche est partageable par URL.

**DISC-03 — Saisons anime** · **MVP**
Vue par saison (hiver, printemps, été, automne + année), avec la saison en cours par défaut et navigation vers les saisons précédentes et suivantes (dont les œuvres « à venir »). Les œuvres sont groupées par format, séries TV d'abord. Dans un groupe : œuvres au score fiable (règle de DISC-04) par score, puis les autres par titre.
- CA1 : Quand j'ouvre la vue saison, alors la saison courante est affichée.

**DISC-04 — Classements anime** · **MVP**
Classement des anime selon le score agrégé du socle, filtrable par format et par année. Seules les œuvres sorties (terminées ou en cours) et référencées par au moins 7 des 10 catalogues du socle sont classées (D-54) : le socle ne donne pas de nombre de votes, et des œuvres à venir ou inconnues y ont 10/10.

**DISC-05 — Classements manga** · **MVP** (PO-03 vérifié, R-05 écarté : V-07)
Classement des manga selon la note MangaDex (note bayésienne, qui détermine l'ordre du tri MangaDex), limité aux 10 000 premières œuvres que l'API permet de parcourir.
- CA1 : Le classement indique explicitement que la note provient de MangaDex.

**DISC-06 — Tendances / populaire** · **MVP (révisable, R-12, PO-02)**
Une vue met en avant des œuvres populaires du moment, aussi affichée sur l'accueil (UI-06) : anime = meilleur score agrégé du socle parmi les œuvres classables (règle de DISC-04) de la saison en cours et de la précédente ; manga = œuvres les plus suivies sur MangaDex, en follows cumulés (PO-02 ; MangaDex n'offre pas de tri par tendance, V-07). Le nombre de follows n'est pas affiché à côté du rang (l'ordre de MangaDex retarde jusqu'à 2,5 % sur ses statistiques).
- CA1 : La vue indique la source du classement (socle anime / MangaDex).

**DISC-07 — Contenu adulte dans la découverte** · **MVP**
Le contenu érotique est masqué par défaut de toutes les vues de découverte et de recommandation ; il apparaît seulement si la préférence PREF-02 est activée. Le contenu pornographique n'apparaît jamais (SRC-05).
- CA1 : Étant donné la préférence désactivée (défaut), quand je cherche le titre exact d'une œuvre érotique, alors elle n'apparaît pas.
- CA2 : Étant donné la préférence activée, alors elle apparaît, avec un indicateur de contenu.

### 3.3 RECO — Recommandations

**RECO-01 — Recommandations personnalisées** · **MVP**
L'app propose des œuvres à partir de la liste et des notes de l'utilisateur, en s'appuyant sur les métadonnées (tags, genres, studios) et les relations entre œuvres. Le MVP **n'utilise pas les listes des autres utilisateurs** (recos collaboratives : Plus tard, PO-06) ni les données communautaires d'AniList ou de MAL.
- CA1 : Les œuvres déjà présentes dans la liste de l'utilisateur (tous statuts) ne sont pas recommandées.
- CA2 : Une liste vide donne une invitation à noter quelques œuvres ou à importer une liste, pas une erreur.
- CA3 : Étant donné une œuvre terminée dont la suite existe et n'est pas dans la liste, alors la suite fait partie des recos.
- CA4 : Les œuvres retirées du catalogue et le contenu adulte masqué (PREF-02) ne sont jamais recommandés.

**RECO-02 — Recos en mode invité, calcul anonyme** · **MVP (révisable, R-03)**
Pour un invité, le navigateur envoie sa liste, le serveur calcule les recos et les renvoie sans rien stocker ni logger.
- CA1 : (vérifiable en revue et en test) aucune trace du contenu de la liste reçue dans les logs, le cache, la base ou les rapports d'erreurs après la requête.

**RECO-03 — Explication** · **MVP**
Chaque reco indique brièvement pourquoi elle est proposée (ex. « parce que vous avez aimé X », « tags communs : … », « suite de X »).

**RECO-04 — Onboarding de notation** · **MVP**
Un parcours optionnel propose de noter un échantillon de titres connus et variés pour amorcer les recos (et sert de repli quand l'import est incomplet).
- CA1 : Les notes saisies dans l'onboarding alimentent la liste de l'utilisateur comme des entrées normales.
- CA2 : Une œuvre notée pendant l'onboarding est enregistrée comme « terminée », sans date de début ni de fin, et n'ajoute aucune activité au jour de l'onboarding (STAT-04 CA4).

### 3.4 LIST — Listes perso

**LIST-01 — Ajouter / retirer une œuvre** · **MVP**
- CA1 : Étant donné une œuvre absente de ma liste, quand je l'ajoute avec un statut, alors elle apparaît dans ma liste sous ce statut.
- CA2 : Quand je retire une œuvre, alors son entrée (progression, note, dates, favori, commentaire) est supprimée après confirmation.

**LIST-02 — Statuts** · **MVP**
Statuts : en cours, terminé, en pause, abandonné, prévu, en revisionnage (anime) / en relecture (manga).
- CA1 : Une entrée a exactement un statut à la fois.

**LIST-03 — Progression** · **MVP**
Progression en épisodes (anime) ou chapitres (manga), avec incrément rapide (+1) depuis la liste, le panneau d'édition et l'accueil (UI-06).
- CA1 : Étant donné une œuvre de N épisodes/chapitres connus, quand je saisis une progression > N, alors la saisie est refusée.
- CA2 : Étant donné une œuvre au total inconnu, alors toute progression entière ≥ 0 est acceptée.
- CA3 : Étant donné une progression qui atteint le total connu, quand je la valide, alors l'app propose de passer le statut à « terminé » (sans l'imposer).

**LIST-04 — Note** · **MVP**
Note entière de 1 à 10 (échelle MAL), facultative.
- CA1 : Une note hors de 1–10 ou non entière est refusée côté client et côté serveur.
- CA2 : Une entrée peut ne pas avoir de note (« non noté »), distinct de toute valeur numérique.

**LIST-05 — Dates** · **MVP**
Date de début et date de fin, facultatives, saisissables manuellement ; proposées automatiquement au passage à « en cours » et à « terminé ».
- CA1 : Une date de fin antérieure à la date de début est refusée.

**LIST-06 — Rewatch / reread** · **MVP**
Compteur de revisionnages/relectures, et statut « en revisionnage / en relecture » pendant un revisionnage en cours.
- CA1 : Quand je termine un revisionnage, alors le compteur augmente de 1 et le statut redevient « terminé ».

**LIST-07 — Favoris** · **MVP**
L'utilisateur marque des **œuvres** comme favorites (pas les studios, personnages ou staff).
- CA1 : Une œuvre favorite reste favorite quel que soit son statut ; elle doit être dans la liste pour être favorite.

**LIST-08 — Vues de la liste** · **MVP**
Liste consultable par type de média et par statut, triable (titre, note, progression, dernière modification) et filtrable, en densité « cartes » ou « lignes compactes » (PREF-05).

**LIST-09 — Commentaire personnel** · **MVP** *(était « Plus tard » en v1.0 ; décision front)*
Un commentaire texte libre et **privé** attaché à une entrée de liste, saisi dans le panneau d'édition (UI-07).
- CA1 : Le commentaire n'est visible que par son auteur ; il n'apparaît sur aucune page publique.
- CA2 : Il suit la logique des données privées (local d'abord, synchronisé pour un compte, SYNC-01) et figure dans l'export (IO-05).
- CA3 : Sa longueur est limitée (2 000 caractères, valeur proposée) ; au-delà, la saisie est refusée côté client et côté serveur.
- Remarque : il est distinct de la future **review** publique (REV-01) ; aucune conversion automatique de l'un vers l'autre n'est prévue.

### 3.5 STAT — Statistiques

**STAT-01 — Temps passé (anime)** · **MVP**
Temps total = somme, pour chaque entrée, des épisodes vus × durée d'un épisode, revisionnages compris.
- CA1 : Étant donné une entrée sans durée connue, alors elle est exclue du calcul et le nombre d'entrées exclues est indiqué.

**STAT-02 — Volume lu (manga)** · **MVP**
Nombre total de chapitres lus, relectures comprises.

**STAT-03 — Répartition par genre** · **MVP**
Répartition des œuvres de la liste par genre (nombre et note moyenne), par type de média.

**STAT-04 — Évolution dans le temps** · **MVP**
Évolution de l'activité par mois ou par année : œuvres terminées, et épisodes/chapitres consommés. Calculée à partir du **journal d'activité** (résumé par jour et par œuvre, ADR-020) ; pour les entrées sans historique (listes importées), à partir des dates des entrées.
- CA1 : Étant donné que j'ai ajouté 3 épisodes d'une œuvre le 12/11, alors la vue mensuelle de novembre compte ces 3 épisodes.
- CA2 : Étant donné une entrée importée sans historique mais avec une date de fin, alors elle compte comme « terminée » dans le mois de cette date.
- CA3 : Les entrées sans historique ni date sont exclues de cette vue et leur nombre est indiqué.
- CA4 : Étant donné un import (MAL ou JSON), l'onboarding (RECO-04) ou le transfert d'une liste d'invité vers un compte, alors aucune activité n'est ajoutée au jour de l'import ou du transfert ; seul l'historique contenu dans les données importées est repris.

Les stats sont disponibles en mode invité comme en mode compte (calculées sur les données locales). L'accueil affiche des mini-stats (UI-06).

### 3.6 DISPO — Où regarder / Où lire

**DISPO-01 — Où regarder (anime)** · **MVP (révisable, R-07)**
La fiche anime liste les plateformes légales de streaming, location ou achat **pour le pays choisi par l'utilisateur** (PREF-01).
- CA1 : Étant donné le pays « France », quand j'ouvre la fiche d'un anime disponible sur une plateforme en France, alors cette plateforme est listée.
- CA2 : La mention « Données de disponibilité : JustWatch » (EN : « Availability data: JustWatch ») est affichée dans le bloc, en texte, sans logo (V-09 § 5.2).
- CA3 : Étant donné un anime sans correspondance avec la source de disponibilités, alors le bloc indique « disponibilité inconnue », sans erreur.
- CA4 : Étant donné un anime rattaché à une saison TMDB, quand la saison a des plateformes pour le pays, alors ce sont elles qui sont listées. Sinon, ce sont celles de la série, avec la mention « disponibilités de la série » (V-03, specs D-41).
- CA5 : Étant donné un film que la correspondance rattache aux spéciaux (saison 0) d'une série, quand une fiche film TMDB est trouvée par la recherche vérifiée, alors ce sont les plateformes du film qui sont listées (V-03 § 6.2).

**DISPO-02 — Pays non défini** · **MVP**
- CA1 : Étant donné qu'aucun pays n'est défini, quand j'ouvre le bloc « Où regarder », alors un sélecteur de pays est proposé (pré-sélection déduite de la langue du navigateur, sans géolocalisation IP).

**DISPO-03 — Où lire (manga)** · **MVP**
La fiche manga liste les liens officiels non localisés fournis par MangaDex (version anglaise officielle, raws officiels, BookWalker, Amazon, eBookJapan, CDJapan…) : clés `engtl`, `raw`, `amz`, `ebj`, `cdj` et `bw` (préfixée par `https://bookwalker.jp/`) de `links`, et valeurs d'`officialLinks` (V-07 § 5). Les autres clés (bases de données, clés inconnues) sont ignorées.
- CA1 : Aucun lien vers MangaDex en tant que lecteur, ni vers un site de scantrad : URL `https` uniquement, domaines `mangadex.org` exclus. Les liens sont saisis par la communauté MangaDex et ne peuvent pas être filtrés par liste blanche (plus de 120 domaines) : le domaine de chaque lien est affiché.

**DISPO-04 — Où lire par pays** · **Plus tard** (aucune source identifiée)

### 3.7 IO — Import / export

**IO-01 — Import XML MAL** · **MVP**
Import d'un fichier XML au format MAL (anime et manga), depuis MAL ou depuis AniList via un outil tiers qui génère ce format. Fonctionne en mode invité (vers la liste locale) et en mode compte. L'import long avance par lots, avec un indicateur de progression, sans bloquer la navigation (NFR-PERF-04).
- CA1 : Étant donné un export MAL valide, quand je l'importe, alors statuts, progression, note, dates et compteur de revisionnage sont repris pour chaque œuvre reconnue.
- CA2 : Étant donné un import interrompu (onglet fermé), quand je reviens, alors je peux le reprendre là où il s'était arrêté.

**IO-02 — Rapport d'import** · **MVP**
- CA1 : Après l'import, un rapport indique le nombre d'entrées importées, ignorées et non reconnues, avec la liste des titres non reconnus.
- CA2 : Les entrées non reconnues peuvent être associées manuellement à une œuvre via une recherche (ou ignorées).

**IO-03 — Conflits à l'import** · **MVP**
- CA1 : Étant donné une œuvre déjà présente dans ma liste, quand l'import contient la même œuvre, alors l'app me demande de choisir une fois pour tout l'import (remplacer toutes / garder les miennes) avant de l'appliquer (PO-07).

**IO-04 — Correspondance des identifiants manga** · **MVP (révisable, R-06)**
Les identifiants MAL des manga sont mis en correspondance avec les œuvres MangaDex (recherche par titre triée par pertinence, puis vérification du lien MAL de MangaDex sur les résultats de la page, ADR-017 précisé par V-07) ; une correspondance trouvée est mémorisée et ne coûte plus aucun appel ensuite.

**IO-05 — Export JSON** · **MVP**
Export de toutes les données privées : entrées (statut, progression, note, dates, rewatch, favori, commentaire), préférences et **journal d'activité** (ADR-020, ADR-021), dans un fichier JSON documenté et versionné.
- CA1 : Disponible en mode invité et en mode compte.
- CA2 : Pour un compte, l'export contient aussi les données de compte détenues par le serveur (pseudo, date de création) (droit d'accès / portabilité RGPD).
- CA3 : Chaque entrée identifie l'œuvre par son type de média et par **plusieurs identifiants** (interne + MAL, AniList, MangaDex… quand ils sont connus), pour rester utilisable hors de l'app.

**IO-06 — Réimport JSON** · **MVP**
- CA1 : Étant donné un fichier exporté par l'app, quand je le réimporte dans une liste vide, alors la liste obtenue (journal d'activité compris) est identique à celle exportée (aller-retour sans perte).
- CA2 : Un fichier d'une version de format antérieure reste importable.

### 3.8 ACC — Comptes et mode invité

**ACC-01 — Mode invité complet** · **MVP**
Toutes les fonctionnalités MVP sont utilisables sans compte. Les données restent dans le navigateur, sur un seul poste ; rien n'est enregistré côté serveur.

**ACC-02 — Avertissement de perte** · **MVP**
- CA1 : En mode invité, un avertissement visible explique le risque de perte (vidage du navigateur, navigation privée) et donne accès à l'export (IO-05).

**ACC-03 — Connexion OAuth Discord** · **MVP**
Connexion via Discord avec le scope minimal `identify`. Aucun e-mail ni mot de passe n'est demandé ni stocké. Le serveur ne conserve que l'identifiant du fournisseur et un pseudo ; les jetons Discord (accès et rafraîchissement) ne sont pas conservés après la connexion. Le pseudo est le nom affiché Discord (`global_name`), sinon le nom d'utilisateur, **recopié à chaque connexion** (Developer Terms 5.b : mise à jour à la demande de l'utilisateur) ; aucun autre champ reçu (avatar, langue, etc.) n'est conservé ni journalisé (V-09 § 4.2).
- CA1 : (vérifiable en revue) la demande d'autorisation Discord ne contient que le scope `identify`.
- CA2 : Une connexion dont le paramètre anti-falsification (`state`) ne correspond pas est refusée.
- CA3 : Étant donné un utilisateur qui a changé son nom affiché sur Discord, quand il se reconnecte, alors son pseudo Torii est mis à jour.

**ACC-04 — Inscription avec données locales** · **MVP**
- CA1 : Étant donné un invité avec une liste locale, quand il crée un compte, alors toute sa liste (journal d'activité compris) est transférée vers le compte, sans perte.

**ACC-05 — Connexion à un compte existant avec données locales** · **MVP**
- CA1 : Étant donné des données locales et un compte existant, quand je me connecte, alors les deux listes sont fusionnées automatiquement selon SYNC-04.

**ACC-06 — Suppression de compte** · **MVP**
- CA1 : Quand je confirme « supprimer mon compte », alors toutes mes données sont effacées côté serveur (compte, entrées, préférences, journal d'activité, sessions), ma session est fermée et mes données locales sont vidées.
- CA2 : L'action exige une confirmation explicite et propose l'export avant suppression.

**ACC-07 — Purge après inactivité** · **MVP**
Les comptes sans **aucune requête authentifiée (synchronisation automatique comprise) pendant 2 ans** sont supprimés automatiquement par un traitement planifié.
- CA1 : Étant donné un compte dont la dernière activité date de plus de 2 ans, quand le traitement s'exécute, alors le compte et toutes ses données sont supprimés.
- CA2 : Étant donné un compte actif via la seule synchronisation automatique, alors il n'est pas purgé.
- CA3 : La règle est annoncée dans la politique de confidentialité et les CGU (pas de préavis individuel, faute d'e-mail).

**ACC-08 — Déconnexion** · **MVP**
Voir SYNC-07.

### 3.9 SYNC — Local-first et synchronisation

**SYNC-01 — Écriture locale d'abord** · **MVP** *(R-01 confirmé, ADR-010)*
Toute modification des données privées (entrées, préférences, journal d'activité) est d'abord enregistrée dans le navigateur, puis, pour un compte, synchronisée avec le serveur. Invité et compte partagent la même logique de stockage.
- CA1 : Une modification apparaît immédiatement dans l'interface, sans attendre la réponse du serveur.

**SYNC-02 — Synchronisation multi-appareils** · **MVP**
- CA1 : Étant donné un compte connecté sur deux appareils, quand je modifie une entrée sur l'appareil A, alors la modification est visible sur l'appareil B après sa prochaine synchronisation (ouverture de l'app, retour sur l'onglet, ou au plus tard après l'intervalle périodique).
- CA2 : Un indicateur montre l'état de synchronisation (à jour / en attente / erreur).
- CA3 : Étant donné deux onglets ouverts sur le même appareil, alors une modification faite dans l'un apparaît dans l'autre, et un seul onglet synchronise à la fois.

**SYNC-03 — Résilience réseau** · **MVP**
- CA1 : Étant donné une perte temporaire de connexion, les modifications faites restent en local et sont synchronisées au retour du réseau, sans perte.
- CA2 : Étant donné un envoi interrompu puis renvoyé, alors aucune modification n'est appliquée deux fois.

**SYNC-04 — Règle de fusion par champ** · **MVP** *(R-02 tranché, ADR-011)*
La fusion se fait **champ par champ** : pour chaque champ, la modification **la plus récente gagne**. L'heure retenue est l'heure de l'action sur l'appareil, plafonnée par l'heure du serveur (SYNC-06). Une suppression d'entrée s'applique elle aussi champ par champ : elle efface les champs modifiés avant elle et laisse ceux modifiés après.
- CA1 : Étant donné le champ « note » de l'entrée X modifié sur A puis, plus tard, sur B, quand les deux synchronisent, alors la note finale est celle de B sur les deux appareils.
- CA2 : Étant donné la progression modifiée hors ligne sur A et la note modifiée sur B, quand les deux synchronisent, alors les deux modifications sont conservées.
- CA3 : Étant donné une modification faite hors ligne hier et envoyée aujourd'hui, et une modification du même champ faite ce matin sur un autre appareil, alors celle de ce matin est conservée.
- CA4 : Étant donné une entrée supprimée sur A et un champ de cette entrée modifié plus tard sur B, alors les deux appareils aboutissent au même état (l'entrée existe avec ce seul champ modifié), **quel que soit l'ordre dans lequel les deux modifications arrivent au serveur**.

**SYNC-05 — Revalidation serveur** · **MVP**
Le serveur revalide chaque opération de synchronisation : autorisation (uniquement ses propres entrées), schéma, règles métier (note 1–10 entière, progression ≤ total connu, statut valide, œuvre existante, dates cohérentes, longueur du commentaire), limites de taille et de débit. Les règles qui portent sur plusieurs champs sont vérifiées sur l'état fusionné.
- CA1 : Étant donné une opération qui vise l'entrée d'un autre utilisateur, alors elle est rejetée.
- CA2 : Étant donné une note de 11 envoyée directement à l'API, alors elle est rejetée avec un code d'erreur et le client restaure la valeur du serveur.
- CA3 : Étant donné un volume d'opérations au-delà des limites, alors les opérations en excès sont refusées avec un code explicite.
- CA4 : Étant donné une date de fin envoyée seule qui, fusionnée, serait antérieure à la date de début en base, alors l'opération est rejetée.

**SYNC-06 — Horodatages plafonnés par le serveur** · **MVP**
L'horodatage retenu pour la fusion est `min(heure de l'appareil, heure du serveur)`.
- CA1 : Étant donné une opération portant un horodatage dans le futur, alors elle ne gagne pas la fusion sur des modifications ultérieures réelles.

**SYNC-07 — Déconnexion bloquante jusqu'à synchronisation** · **MVP (révisable, R-08)**
- CA1 : Étant donné des modifications non synchronisées, quand je me déconnecte, alors une fenêtre de chargement s'affiche, la synchronisation se termine, puis la déconnexion et le vidage des données locales se font automatiquement.
- CA2 : Étant donné aucune modification en attente, alors la déconnexion est immédiate.
- CA3 : Après déconnexion, aucune donnée privée de l'utilisateur ne reste dans le navigateur.
- CA4 : Étant donné une synchronisation qui échoue (hors ligne, erreur serveur) après plusieurs tentatives, alors l'app propose « rester connecté » ou « me déconnecter quand même » ; dans le second cas, un export complet (IO-05), modifications non envoyées comprises, est d'abord téléchargé automatiquement, puis la déconnexion a lieu (PO-05).

**SYNC-08 — Périmètre du local-first** · **MVP**
Le local-first ne concerne que les données privées (entrées, préférences, journal d'activité). Tout ce qui est public ou concerne d'autres utilisateurs (reviews, social) passe directement par le serveur.

### 3.10 PREF — Préférences

**PREF-01 — Pays** · **MVP** — réglage du pays utilisé par « Où regarder ». Modifiable à tout moment.
**PREF-02 — Contenu érotique** · **MVP** — désactivé par défaut ; activable par l'utilisateur (voir DISC-07).
- CA1 : Activer le contenu érotique demande de confirmer avoir 18 ans ou plus (déclaration sans vérification ; Discord Developer Policy, règle 10 ; V-09 E-66). Sans confirmation, la préférence reste désactivée.
**PREF-03 — Langue de l'interface** · **MVP** — FR ou EN (voir LANG-01).
**PREF-04 — Thème** · **MVP** — sombre (défaut) ou clair (voir UI-01).
**PREF-05 — Densité de la liste** · **MVP** — cartes ou lignes compactes (voir LIST-08).
- CA commun : les préférences suivent la même logique que les données privées (local, puis synchronisées pour un compte) et figurent dans l'export.

### 3.11 LANG — Langue et titres

**LANG-01 — Interface bilingue** · **MVP**
Interface intégralement disponible en français et en anglais ; langue initiale déduite du navigateur, puis modifiable (PREF-03).
- CA1 : Aucun texte d'interface n'est affiché dans une autre langue que celle choisie (hors données des sources), messages d'erreur compris (NFR-I18N-04).

**LANG-02 — Titre affiché** · **MVP** *(reformulée, ADR-014)*
Chaque œuvre a un **titre par défaut** fourni par la source (souvent du romaji, parfois de l'anglais, ex. « Death Note »).
- **Titre principal** : titre dans la langue de l'interface s'il est connu, sinon titre par défaut.
  - Interface FR : titre français, sinon anglais, sinon titre par défaut.
  - Interface EN : titre anglais, sinon titre par défaut.
- Le **titre par défaut est toujours affiché** en complément, **sauf s'il est identique** au titre principal.
- Le titre natif n'est pas affiché.
- Dans les listes et cartes, le titre localisé n'apparaît que s'il est déjà connu (fiche déjà consultée) ; sinon le titre par défaut est affiché seul.
- CA1 : Étant donné une interface FR et un anime sans titre français mais avec titre anglais, alors le titre principal est le titre anglais et le titre par défaut est affiché en dessous.
- CA2 : Étant donné l'anime « Death Note » (titre par défaut = titre anglais), alors un seul titre est affiché.
- CA3 : Étant donné que la source des titres localisés est indisponible, alors le titre par défaut est affiché seul, sans erreur.

**LANG-03 — Synopsis** · **MVP**
Synopsis dans la langue de l'interface si disponible, sinon dans l'autre langue de l'interface, avec une mention de la langue.
- CA1 : Étant donné un anime rattaché à une saison TMDB autre que « saison 1 sans décalage », alors le synopsis affiché est celui de la saison, puis le synopsis anglais propre à l'œuvre (Jikan), **jamais celui de la série entière** (V-03 § 5.3, specs D-41).

### 3.12 UI — Interface *(décisions de [[design-front]])*

La référence visuelle est le **design system** (tokens, composants de référence) et les **maquettes** listés dans [[design-front]].

**UI-01 — Thème** · **MVP**
Thème **sombre par défaut** (gris très sombre, pas noir pur), avec une bascule vers le thème clair (PREF-04). La préférence de thème du système n'est pas suivie.
- CA1 : Étant donné une première visite avec un système réglé en thème clair, alors l'app s'affiche en thème sombre.
- CA2 : Quand je bascule en thème clair, alors le choix est conservé aux visites suivantes, sans flash du thème sombre au chargement.

**UI-02 — Couleurs sémantiques** · **MVP**
Couleur d'accent vermillon ; le rouge est **réservé aux erreurs** ; le statut « abandonné » est affiché en gris. Chaque statut a une couleur distincte, toujours accompagnée de son **libellé** (pas d'information portée par la couleur seule) ; le statut « en revisionnage / en relecture » remplace la pastille de couleur par une icône.

**UI-03 — Navigation** · **MVP**
Sur grand écran, une **barre en haut** : logo, Accueil, Découvrir, Ma liste, Stats, champ de recherche toujours visible, indicateur de synchronisation (SYNC-02 CA2), accès au compte. Sur mobile, une **barre d'onglets en bas** reprend les entrées principales.
- CA1 : Étant donné un écran de largeur mobile, alors la barre d'onglets du bas est affichée et la barre du haut est réduite.

**UI-04 — Raccourci de recherche** · **MVP**
La touche `/` place le focus dans le champ de recherche (hors saisie en cours). Aucun autre raccourci global au MVP.
- CA1 : Étant donné que je tape dans un champ de texte, quand j'appuie sur `/`, alors le caractère est saisi normalement.

**UI-05 — Utilisation de l'espace** · **MVP**
Le contenu occupe toute la largeur disponible (plafond d'environ 2 000 px) ; les grilles de couvertures ajoutent des colonnes quand la largeur augmente ; seul le texte long (synopsis) a une largeur de lecture limitée.

**UI-06 — Accueil tableau de bord** · **MVP**
L'accueil n'est jamais vide. Il présente : **En cours** (avec bouton +1), **Pour toi** (recos), **Cette saison**, **Populaire** (DISC-06), **mini-stats**, et un emplacement réservé à « Nouveaux épisodes cette semaine » (SUIVI, plus tard).
- CA1 : Étant donné une liste vide, alors l'accueil propose l'onboarding (import MAL ou choix de titres, RECO-04) à la place des sections personnelles, et garde les sections publiques.
- CA2 : Quand j'appuie sur +1 dans « En cours », alors la progression augmente immédiatement (SYNC-01).

**UI-07 — Panneau d'édition d'une entrée** · **MVP**
L'édition d'une entrée (statut, progression, note, dates, rewatch, favori, commentaire) se fait dans un **panneau latéral droit** ; la liste reste visible, et cliquer une autre entrée met le panneau à jour. Sur mobile, c'est une **feuille qui monte du bas**.
- CA1 : Étant donné le panneau ouvert sur l'entrée A, quand je clique l'entrée B, alors le panneau affiche B sans se fermer.
- CA2 : Le panneau se ferme avec Échap et rend le focus à l'élément d'origine (NFR-A11Y-01).

**UI-08 — Densité** · **MVP**
La liste s'affiche en cartes ou en lignes compactes selon PREF-05.

**UI-09 — En-tête de fiche** · **MVP**
L'en-tête de fiche affiche la bannière TMDB quand elle existe, sinon un fond flouté tiré de la couverture.

**UI-10 — Mobile d'abord** · **MVP**
Chaque écran est conçu et testé d'abord en largeur mobile, puis étendu aux grands écrans.
- CA1 : Tous les parcours MVP sont réalisables sur un écran de 360 px de large, sans défilement horizontal.

**UI-11 — États obligatoires par écran** · **MVP**
Chaque écran gère quatre états en plus du nominal : **chargement**, **vide**, **erreur**, **hors ligne**.
- CA1 : Étant donné une perte de réseau, quand j'ouvre une page privée (liste, stats), alors elle s'affiche depuis les données locales avec une mention « hors ligne ».
- CA2 : Étant donné une perte de réseau, quand j'ouvre une page publique non disponible localement, alors un état « hors ligne » explicite s'affiche (pas une page blanche ni une erreur technique).

**UI-12 — Listes longues repliées** · **MVP**
Sur une page, une liste qui dépasse son seuil (tags, personnages, staff, œuvres liées, noms de studios ou de producteurs) n'affiche que ses premiers éléments, suivis d'un bouton « Voir plus » qui affiche tout. Le seuil dépend de la liste (T-316).
- CA1 : Étant donné une liste plus longue que son seuil, quand j'ouvre la page, alors seuls les premiers éléments sont affichés avec « Voir plus » et le nombre d'éléments cachés. Quand je clique, alors toute la liste s'affiche et le bouton devient « Voir moins », qui la replie.
- CA2 : Étant donné une liste qui ne dépasse son seuil que d'un élément, alors elle est affichée en entier, sans bouton.

### 3.13 LEG — Pages légales et attributions

**LEG-01 — Mentions légales** · **MVP** — nom de l'éditeur, un moyen de contact, nom, adresse et téléphone de l'hébergeur (LCEN art. 1-1).
**LEG-02 — Politique de confidentialité** · **MVP** — traitements, bases légales, durée de conservation (2 ans d'inactivité), **sous-traitants** (Vercel, Supabase, Upstash, Sentry ; GitHub à partir du lancement public ; pour Sentry : IP reçue pour l'acheminement des rapports sans être conservée, et transferts hors UE encadrés par son DPA, V-05), **destinataires techniques** (CDN d'images du socle anime et de TMDB, qui reçoivent l'adresse IP ; les couvertures MangaDex passent par Vercel, et MangaDex ne reçoit pas l'IP du visiteur, V-07), Discord comme responsable de traitement distinct, droits et adresse de contact dédiée.
**LEG-03 — CGU** · **MVP** — CGU simples (sans contenus utilisateurs publics au MVP), mention de la purge à 2 ans.
**LEG-04 — Sources et attributions** · **MVP** — page listant chaque source avec sa licence et l'attribution exigée : anime-offline-database (cedya77) **et** manami-project (ODbL 1.0 / DbCL 1.0, avec lien vers la publication de nos modifications, ADR-016), TMDB (**logo TMDB approuvé**, non modifié, moins visible que celui de Torii, avec un lien vers themoviedb.org ; mention « This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB. », API Terms of Use § 3, en anglais mot pour mot sur les deux langues, suivie d'une traduction sur la page française ; V-09 § 5.1), JustWatch (« Les disponibilités (« Où regarder ») proviennent de JustWatch, via l'API de TMDB. » ; V-09 § 5.2), **MyAnimeList via Tenrai API** (attribution non exigée par Tenrai, « appréciée » ; texte : V-08 § 9.3, avec mention de non-affiliation ; ADR-029), MangaDex, **Wikidata** (CC0, citation demandée) et **Anime-Lists/anime-lists**, issu de ScudLee/anime-lists (correspondances anime → TMDB, utilisées **sans licence explicite**, retirées sur simple demande à l'adresse de contact de LEG-02 ; V-03 § 14.4, § 15).
**LEG-05 — Accès aux pages légales** · **MVP** — accessibles depuis toutes les pages (pied de page, ou menu du compte sur mobile), en FR et EN.
- CA commun : aucune bannière cookies n'est affichée ; aucun traceur non exempté n'est déposé (Sentry compris).

### 3.14 SRC — Sources, mise à jour et cache

**SRC-01 — Mise à jour hebdomadaire du socle anime** · **MVP**
Un traitement planifié hebdomadaire récupère la dernière version du socle anime, ajoute/met à jour les œuvres et gère les entrées supprimées.
- CA1 : Étant donné une œuvre retirée du socle mais présente dans des listes, alors les entrées utilisateur ne sont pas perdues (l'œuvre est marquée comme retirée ou fusionnée selon le cas).
- CA2 : Un échec du traitement n'altère pas le catalogue existant et est signalé à l'administrateur (NFR-OPS-01).
- CA3 : Une œuvre inchangée depuis la dernière exécution n'est pas réécrite.

**SRC-02 — Proxy et cache** · **MVP**
Les données d'enrichissement (titres localisés, synopsis, disponibilités, personnages…) et les données manga sont obtenues à la demande via le serveur et conservées en cache court. Le navigateur n'appelle jamais directement les API tierces. **Exception validée** : les images sont chargées directement depuis les CDN des sources (ADR-018).
- CA1 : Deux consultations rapprochées de la même fiche ne génèrent qu'un appel à la source.

**SRC-03 — Stockage minimal manga** · **MVP**
Seul le minimum nécessaire est conservé durablement pour les manga présents dans les listes des utilisateurs ; pas de copie massive du catalogue MangaDex.

**SRC-04 — Adaptateurs désactivables** · **MVP**
Chaque source passe par un adaptateur interchangeable ; les sources complémentaires (Jikan notamment) peuvent être désactivées sans modifier le reste de l'app.
- CA1 : Étant donné Jikan désactivé, alors l'app fonctionne normalement, sans personnages ni staff, et avec le titre par défaut seul pour les anime (LANG-02 CA3).

**SRC-05 — Filtrage du contenu** · **MVP**
Le contenu pornographique est exclu à l'entrée (anime et manga). Le contenu érotique est marqué pour pouvoir être masqué (DISC-07).
- CA1 : Aucune œuvre classée pornographique ne peut être affichée, recherchée, importée dans une liste ou recommandée.
- CA2 : Toute requête manga vers la source précise explicitement les classements de contenu acceptés.
- CA3 : Toute réponse manga de la source classée pornographique est rejetée et traitée comme introuvable, y compris pour un accès par identifiant ; une réponse classée érotique n'est servie que si PREF-02 est activé (V-02).

**SRC-06 — Respect des limites des sources** · **MVP**
Les limites de débit documentées de chaque source sont respectées en toutes circonstances (y compris lors d'un import massif), avec un quota partagé entre toutes les instances du serveur.

### 3.15 Plus tard (exigences d'intention)

- **REV-01 — Reviews** · Plus tard — un commentaire public attaché à la note d'une œuvre, un par utilisateur et par œuvre. Passe par le serveur (SYNC-08).
- **REV-02 — Signalement** · Plus tard — tout contenu public peut être signalé.
- **REV-03 — Modération** · Plus tard — traitement des signalements, retrait, CGU renforcées (LCEN, DSA).
- **SOC-01 — Profils publics** · Plus tard — profil et liste visibles selon un réglage de visibilité.
- **SOC-02 — Follow et fil d'activité** · Plus tard (s'appuie sur le journal d'activité).
- **SOC-03 — Forum, listes partagées, watch parties** · Plus tard.
- **SUIVI-01 — Planning de diffusion** · Plus tard.
- **SUIVI-02 — Notifications** · Plus tard (sans e-mail : canal à définir).
- **RECO-05 — Recos collaboratives** · Plus tard (PO-06).

---

## 4. Exigences non fonctionnelles

Toutes les exigences non fonctionnelles (NFR-*) s'appliquent au MVP.

### 4.1 NFR-SEC — Sécurité
- **NFR-SEC-01** : identifiant de session en cookie HttpOnly, Secure, SameSite, jamais en stockage local ; sessions révocables côté serveur.
- **NFR-SEC-02** : toutes les écritures sont revalidées côté serveur (SYNC-05) ; le client n'est jamais une source de confiance.
- **NFR-SEC-03** : limitation de débit sur les endpoints sensibles (envoi des modifications de synchronisation, recos, import, authentification) : par utilisateur pour un compte, sinon par **adresse IP réelle du visiteur** (et non celle d'un intermédiaire technique), de sorte que les invités ne partagent pas un quota commun.
- **NFR-SEC-04** : vidage des données privées locales à la déconnexion (SYNC-07) et à la suppression de compte.
- **NFR-SEC-05** : aucun secret (clés d'API des sources, secret OAuth) exposé au navigateur.
- **NFR-SEC-06** : protections web usuelles (en-têtes de sécurité, protection CSRF, échappement des contenus provenant des sources).
- **NFR-SEC-07** : l'API n'est utilisable que via le domaine principal ; un appel direct à son adresse technique est refusé (ADR-004).

### 4.2 NFR-RGPD — Données personnelles
- **NFR-RGPD-01 — Minimisation** : invité = rien côté serveur ; compte = identifiant fournisseur + pseudo + données privées (entrées, préférences, journal d'activité) + sessions + appareils synchronisés (identifiant technique du navigateur, date de dernière synchronisation).
- **NFR-RGPD-02 — Aucune journalisation** du contenu des listes reçues pour les recos invité.
- **NFR-RGPD-03 — Droits** : accès/portabilité (IO-05), effacement (ACC-06), contact (LEG-02).
- **NFR-RGPD-04 — Conservation** : purge à 2 ans d'inactivité (ACC-07) ; journal d'activité conservé aussi longtemps que le compte ; durée des logs de sécurité et des compteurs de limitation de débit définie et annoncée.
- **NFR-RGPD-05 — Registre des traitements** tenu dans le dépôt : comptes, synchronisation, **journal d'activité**, logs de sécurité, limitation de débit, **suivi d'erreurs (Sentry)**, recos anonymes ; **sauvegardes** ajoutées au lancement public (NFR-OPS-02).
- **NFR-RGPD-06 — Données en UE** : base de données, cache et fonctions serveur en région UE — **Paris de préférence, sinon Francfort** (ADR-022) ; suivi d'erreurs (Sentry) en région UE (Francfort).
- **NFR-RGPD-07 — Pas de traceur non exempté** au MVP (pas d'analytics, pas de bouton social tiers, pas de session replay).
- **NFR-RGPD-08 — Rapports d'erreurs sans données personnelles** : ni IP, ni cookie, ni contenu de liste, ni corps de requête de synchronisation, d'import ou de recos.
- **NFR-RGPD-09 — Pas d'appel à des services tiers pour les polices** : la police est auto-hébergée.

### 4.3 NFR-PERF — Performance *(cibles indicatives, H-03)*
- **NFR-PERF-01** : les actions sur la liste (changer un statut, +1 épisode) sont reflétées dans l'interface en moins de 100 ms (écriture locale).
- **NFR-PERF-02** : une fiche s'affiche en moins de 2,5 s (LCP) sur une connexion mobile moyenne, l'enrichissement pouvant arriver ensuite.
- **NFR-PERF-03** : la recherche renvoie ses résultats en moins de 1 s pour le catalogue anime local.
- **NFR-PERF-04** : un import MAL de 1 000 entrées se termine sans bloquer l'interface, avec un indicateur de progression.
- **NFR-PERF-05** : la synchronisation de déconnexion (SYNC-07) prend quelques secondes au plus dans le cas courant.

### 4.4 NFR-I18N — Internationalisation
- **NFR-I18N-01** : aucun texte d'interface en dur ; ajouter une langue ne demande que des fichiers de traduction.
- **NFR-I18N-02** : dates, nombres et durées formatés selon la langue de l'interface.
- **NFR-I18N-03** : URLs et contenus partagés stables quelle que soit la langue.
- **NFR-I18N-04** : le serveur ne renvoie jamais de message en langue naturelle ; il renvoie des **codes d'erreur stables** que le client traduit (voir NFR-MAINT-05).

### 4.5 NFR-A11Y — Accessibilité *(cible : WCAG 2.2 niveau AA, H-04)*
- **NFR-A11Y-01** : navigation complète au clavier, focus visible.
- **NFR-A11Y-02** : contrastes conformes AA dans les deux thèmes.
- **NFR-A11Y-03** : textes alternatifs pour les images signifiantes ; composants interactifs (notes, sélecteurs de statut, panneau d'édition) annoncés correctement aux lecteurs d'écran.
- **NFR-A11Y-04** : contrôle automatisé de l'accessibilité dans la chaîne de tests (pages et composants).

### 4.6 NFR-RES — Résilience des sources
- **NFR-RES-01** : la panne d'une source, ou du cache, n'empêche jamais l'accès aux listes, à la progression ni aux stats.
- **NFR-RES-02** : en cas de panne, les données en cache sont servies même expirées, dans une limite de durée par source.
- **NFR-RES-03** : une source peut être remplacée (ex. bascule du socle cedya77 vers le plan B) en changeant d'adaptateur, sans modifier les domaines fonctionnels.
- **NFR-RES-04** : les erreurs de source sont journalisées (sans données personnelles) pour diagnostic.

### 4.7 NFR-MAINT — Maintenabilité
- **NFR-MAINT-01 — Traçabilité** : chaque exigence MVP est vérifiée par au moins un test automatisé dont le **nom contient l'identifiant** de l'exigence (ex. `[SYNC-04] …`), sauf les exigences explicitement vérifiées en revue. Deux contrôles en CI (ADR-026) :
  - **dès que la CI existe** (tâche T-109), la CI **échoue si une exigence contrôlée de la tâche en cours** (backlog) n'a pas de test ajouté ou modifié par cette tâche ;
  - une **matrice de couverture** exigences × tests est produite à chaque exécution ; elle devient **bloquante au lancement public** (la CI échoue alors si une exigence MVP n'a aucun test).
- **NFR-MAINT-02** : adaptateurs de sources testables avec des réponses enregistrées ; aucun appel réel aux sources en CI.
- **NFR-MAINT-03** : le format d'export JSON est versionné et documenté (schéma publié).
- **NFR-MAINT-04 — Règles de dépendances** : les règles de dépendances entre couches (le cœur métier n'importe ni le framework ni l'infrastructure ; le domaine partagé n'importe que les schémas partagés) sont **vérifiées automatiquement en CI** (ADR-027).
- **NFR-MAINT-05 — Codes d'erreur stables** : chaque erreur métier a un code stable, défini à un seul endroit et partagé entre client et serveur ; un code existant n'est jamais réutilisé avec un autre sens.
- **NFR-MAINT-06 — Composants documentés** : chaque composant d'interface réutilisable a des stories couvrant tous ses états, avec contrôle d'accessibilité, exécutées en CI.

### 4.8 NFR-OPS — Exploitation
- **NFR-OPS-01 — Supervision des jobs** : chaque traitement planifié trace son exécution (début, fin, statut, compteurs, erreur) ; l'administrateur est alerté si un job échoue ou ne s'exécute pas dans le délai attendu ; un point de contrôle de santé vérifie la base et le cache.
- **NFR-OPS-02 — Sauvegardes avant lancement public** : **condition du lancement public** (ouverture des comptes à de vrais utilisateurs) : sauvegarde quotidienne chiffrée de la base, conservée 30 jours, **restauration testée** au moins une fois avant le lancement puis chaque mois (ADR-023). Aucune sauvegarde n'est exigée pendant le développement (données de test).
- **NFR-OPS-03 — Check-list de lancement public** : le lancement public n'a lieu qu'une fois la check-list validée : sauvegardes et restauration (NFR-OPS-02), registre et politique de confidentialité à jour (GitHub ajouté aux sous-traitants), pages légales en ligne, DPA vérifiés, supervision active, matrice de traçabilité complète (NFR-MAINT-01).

---

## 5. Contraintes

### 5.1 CTR-TECH — Contraintes techniques décidées *(détail dans [[decisions-architecture]])*
- **CTR-TECH-01** : architecture **local-first** pour les données privées, synchronisation maison push/pull (ADR-010).
- **CTR-TECH-02** : front et API hébergés sur **Vercel** (ADR-003, ADR-004, ADR-008), offres gratuites.
- **CTR-TECH-03** : base **Postgres chez Supabase**, utilisée uniquement comme Postgres managé, en région UE (ADR-005, ADR-006). MongoDB abandonné.
- **CTR-TECH-04** : authentification par **OAuth Discord** (scope `identify`) implémentée dans l'API, sessions maison (ADR-007).
- **CTR-TECH-05** : **adaptateurs interchangeables** pour toutes les sources (ADR-027).
- **CTR-TECH-06** : **socle anime local** (fork cedya77 ; plan B athanasso) + **enrichissement par proxy et cache** (TMDB, Jikan) (ADR-013, ADR-014). Wikidata : plus tard, sauf pour la correspondance anime → TMDB (Wikidata, puis Anime-Lists sans licence, puis recherche ; ADR-017, D-41).
- **CTR-TECH-07** : **MangaDex** comme source principale manga, en proxy + cache, sans endpoints chapitres ni MangaDex@Home.
- **CTR-TECH-08** : aucun appel à l'API AniList.
- **CTR-TECH-09** : cache et limitation de débit dans **Redis (Upstash)**, région UE (ADR-009).
- **CTR-TECH-10** : monorepo TypeScript, front Next.js, API NestJS, domaine métier partagé client/serveur (ADR-001, ADR-002, ADR-003, ADR-027).
- **CTR-TECH-11** : interface construite avec Tailwind CSS + shadcn/ui, composants documentés dans Storybook, police Inter auto-hébergée ([[design-front]]).
- **CTR-TECH-12** : tâches planifiées via cron Vercel et GitHub Actions ; suivi d'erreurs Sentry (ADR-024).
- **CTR-TECH-13** : identifiants de code en anglais, documentation en français (ADR-028).

### 5.2 CTR-LIC — Licences et attributions
- **CTR-LIC-01** : socle anime sous ODbL 1.0 / DbCL 1.0 → attribution à cedya77 **et** manami-project ; socle stocké sans modification, nos modifications séparées et publiées sous ODbL (ADR-016).
- **CTR-LIC-02** : MangaDex → crédit visible, aucune pub, aucun service payant, dons autorisés ; pas de lecture de chapitres.
- **CTR-LIC-03** : TMDB → attribution (logo et mention, LEG-04 ; nom « TMDB » ou « The Movie Database »), cache **6 mois au plus** pour toute information obtenue par l'API, identifiants et numéros de saison compris (API Terms of Use 1.C, V-03, V-09 ; specs 2.4) ; images affichées sans modification des fichiers ; aucune publicité ni fonction payante ; dons soumis à l'accord écrit de TMDB (V-09 § 3.4) ; disponibilités → attribution JustWatch.
- **CTR-LIC-04** : MyAnimeList → crédit « MyAnimeList, via Tenrai API », avec mention de non-affiliation (Tenrai : attribution appréciée, non exigée ; cache et stockage permis ; pas d'API concurrente, ce que Torii n'est pas ; V-08, ADR-029). (Wikidata, CC0, attribution de courtoisie le jour où il sera utilisé.)
- **CTR-LIC-05** : MangaBaka exclu comme source.

### 5.3 CTR-LEG — Contraintes légales
- **CTR-LEG-01** : mentions légales LCEN art. 1-1 avec le nom de l'éditeur.
- **CTR-LEG-02** : RGPD (bases légales : exécution du service pour les comptes, intérêt légitime pour les logs de sécurité, la limitation de débit et le suivi d'erreurs).
- **CTR-LEG-03** : pas de bandeau cookies tant que seuls des traceurs exemptés sont utilisés ; toute évolution (analytics, boutons sociaux) réexamine ce point.
- **CTR-LEG-04** : contenu pornographique exclu (obligation de vérification d'âge, loi SREN / référentiel Arcom ; PO-04).
- **CTR-LEG-05** : à l'arrivée des contenus publics (reviews, social) : statut d'hébergeur de contenus, signalement et modération (LCEN, DSA).
- **CTR-LEG-06** : sécurité proportionnée au risque (art. 32 RGPD), dont la capacité à rétablir les données → NFR-OPS-02.

---

## 6. Données (modèle conceptuel)

Le modèle physique (tables, colonnes, index) est dans [[specs-techniques]].

### 6.1 Entités
| Entité | Rôle | Remarques |
|---|---|---|
| **TypeMédia** | anime, manga ; plus tard light novel, manhwa, donghua | porte l'unité de progression (épisode, chapitre…) et les règles propres au type |
| **Œuvre** | une entrée du catalogue | type de média, format, statut de diffusion/publication, total d'unités (facultatif), durée d'unité (facultatif), saison/année, démographie, classement de contenu (tout public / érotique), scores externes, état (active / retirée / fusionnée) |
| **Titre** | un titre d'une œuvre | **titre par défaut** (un par œuvre) ou synonyme ; langue facultative (souvent inconnue pour les synonymes du socle) |
| **Description** | synopsis | par langue, avec provenance (non stocké durablement pour l'anime : cache) |
| **IdentifiantExterne** | correspondance avec une source | source (MAL, AniList, MangaDex, TMDB, Wikidata…) + identifiant ; base de l'import et de l'enrichissement ; les correspondances trouvées à l'import sont mémorisées |
| **RelationŒuvre** | lien entre deux œuvres | type (suite, préquelle, spin-off, adaptation…) ; peut traverser les types de médias |
| **Organisation** | studio, producteur, éditeur | rôle par œuvre |
| **Personne** | auteur, artiste, staff | rôle par œuvre ; auteurs/artistes manga au MVP, staff anime partiel |
| **Personnage** | personnage d'une œuvre | partiel, optionnel (cache) |
| **Genre / Tag** | classification | provenance par source |
| **Disponibilité** | offre « Où regarder » ou lien « Où lire » | œuvre, plateforme, type d'offre, pays (facultatif : absent = non localisé), provenance (cache) |
| **Provenance** | origine d'une donnée | source, date de récupération, licence ; sert aux attributions et à l'expiration du cache |
| **Utilisateur** | compte | pseudo, date de création, date de dernière activité (ACC-07) |
| **IdentitéFournisseur** | lien OAuth | fournisseur (Discord…) + identifiant ; plusieurs par utilisateur possible plus tard |
| **Session** | connexion active | révocable ; sert à mesurer la dernière activité |
| **Appareil** | navigateur synchronisé d'un compte | sert à l'idempotence de la synchronisation |
| **Préférences** | réglages | pays, contenu érotique, langue, thème, densité ; **horodatage de dernière modification par champ** |
| **EntréeDeListe** | une œuvre dans la liste d'un utilisateur | statut, progression, note 1–10 (facultative), dates de début/fin, compteur de revisionnage, favori, **commentaire personnel**, **horodatage de dernière modification par champ**, marqueur de suppression |
| **Activité** *(MVP)* | journal résumé **par jour et par œuvre** | ex. « 12/11 : +3 épisodes de X ; statut → terminé » ; alimenté par les actions de l'utilisateur (pas par les imports ni par le transfert invité → compte) ; ajouts seulement ; inclus dans l'export, effacé avec le compte |
| **Review** *(Plus tard, prévue dès le MVP)* | commentaire public | rattachée à une EntréeDeListe (donc à une note), visibilité, état de modération ; distincte du commentaire personnel |
| **Signalement** *(Plus tard)* | signalement d'un contenu public | contenu visé, motif, état |

### 6.2 Relations principales
```mermaid
erDiagram
    TYPE_MEDIA ||--o{ OEUVRE : classe
    OEUVRE ||--o{ TITRE : "a"
    OEUVRE ||--o{ DESCRIPTION : "a"
    OEUVRE ||--o{ IDENTIFIANT_EXTERNE : "est connue sous"
    OEUVRE ||--o{ RELATION_OEUVRE : source
    OEUVRE ||--o{ RELATION_OEUVRE : cible
    OEUVRE }o--o{ ORGANISATION : "produite par (rôle)"
    OEUVRE }o--o{ PERSONNE : "créée par (rôle)"
    OEUVRE }o--o{ PERSONNAGE : "met en scène"
    OEUVRE }o--o{ GENRE_TAG : "classée"
    OEUVRE ||--o{ DISPONIBILITE : "disponible via"
    UTILISATEUR ||--|{ IDENTITE_FOURNISSEUR : "s'authentifie via"
    UTILISATEUR ||--o{ SESSION : "a"
    UTILISATEUR ||--o{ APPAREIL : "synchronise depuis"
    UTILISATEUR ||--|| PREFERENCES : "a"
    UTILISATEUR ||--o{ ENTREE_DE_LISTE : possede
    OEUVRE ||--o{ ENTREE_DE_LISTE : "suivie dans"
    UTILISATEUR ||--o{ ACTIVITE : "journal"
    OEUVRE ||--o{ ACTIVITE : "concerne"
    ENTREE_DE_LISTE ||--o| REVIEW : "commentée publiquement par"
    REVIEW ||--o{ SIGNALEMENT : "signalée par"
```

### 6.3 Règles de modèle
- **Unicité** : une seule EntréeDeListe par utilisateur et par œuvre ; une seule Review par EntréeDeListe ; une seule Activité par utilisateur, œuvre et jour.
- **Invité** : mêmes entités EntréeDeListe, Préférences et Activité, stockées uniquement dans le navigateur, sans Utilisateur serveur.
- **Extensibilité** : aucune entité privée (EntréeDeListe, Activité, stats) ne dépend d'un champ propre à l'anime ou au manga ; les spécificités passent par TypeMédia.
- **Provenance** : toute donnée issue d'une source est rattachable à sa Provenance (attributions, cache, retrait).
- **Retrait d'une œuvre** : une œuvre retirée ou fusionnée par sa source reste référencée par les entrées existantes.
- **Séparation du socle (ODbL)** : les données du socle anime ne sont jamais modifiées sur place ; nos ajouts et décisions sont stockés à part.
- **Suppressions synchronisées** : une entrée supprimée laisse un marqueur pendant un délai fixé, pour que les autres appareils l'apprennent ; la suppression s'applique champ par champ (SYNC-04).

---

## 7. Hypothèses et points ouverts

### 7.1 Hypothèses
| ID | Hypothèse | Impact si fausse |
|---|---|---|
| H-01 | La note /10 est entière (comme MAL) | Validation (LIST-04, SYNC-05), import, stats |
| H-02 | Les volumes lus (présents dans le XML MAL) ne sont pas suivis au MVP et sont ignorés à l'import | Ajout d'un champ de progression, import, stats |
| H-03 | Les cibles de performance de 4.3 sont indicatives | Choix d'architecture plus ou moins exigeants |
| H-04 | Cible d'accessibilité WCAG 2.2 AA | Effort de conception et de test |
| H-05 | Le stockage local du mode invité / local-first est exempté de consentement (interprétation à confirmer) | Bandeau de consentement nécessaire, impact UX majeur |
| H-06 | Le pays par défaut se déduit de la langue du navigateur, sans géolocalisation IP | Nouveau traitement à déclarer |
| H-07 | Le volume d'utilisateurs reste modeste (projet portfolio) et tient dans les offres gratuites | Coûts d'hébergement, quotas des sources, stratégie de cache |
| H-08 | Le commentaire personnel (LIST-09) est privé et limité à 2 000 caractères | Visibilité, modération, modèle de données |
| H-09 | Sentry peut fonctionner côté navigateur sans cookie ni identifiant persistant (**vérifiée par V-05**, specs D-43) | Sentry front retiré ou bandeau de consentement |

### 7.2 Points ouverts
| ID | Point | Statut | Impact |
|---|---|---|---|
| PO-01 | Correspondance des identifiants manga MAL → MangaDex | **Approche décidée** (ADR-017) ; taux réel à mesurer | Qualité de l'import manga (IO-04) |
| PO-02 | Base de calcul des tendances / « Populaire » | **Résolu** (28/11) : anime = score agrégé du socle sur la saison en cours et la précédente ; manga = tri MangaDex par nombre de follows | DISC-06, UI-06 |
| PO-03 | Faisabilité d'un classement manga par note MangaDex (tri, limites de débit) | **Vérifié** (V-07, 02/12) : tri `order[rating]=desc` sur la note bayésienne, au moins 1 157 votes dans les 20 premières œuvres, fenêtre de 10 000 œuvres ; note lue par `GET /statistics/manga` ; DISC-05 maintenu | DISC-05 |
| PO-04 | Contenu pornographique : réévaluer une option d'activation après vérification légale (SREN / Arcom) | Exclu au MVP | SRC-05, PREF-02 |
| PO-05 | Comportement de SYNC-07 si la synchronisation échoue | **Résolu** (28/11) : nouvelles tentatives, puis choix « rester connecté » / « me déconnecter quand même » avec export complet automatique préalable, modifications non envoyées comprises (SYNC-07 CA4) | Risque de perte ou de blocage |
| PO-06 | Recos collaboratives | **Reporté en « Plus tard »** (ADR-019, RECO-05) ; traitement RGPD à faire à ce moment-là | RGPD, qualité des recos |
| PO-07 | Règle de conflit à l'import (IO-03) | **Résolu** (28/11) : choix global « remplacer tout / garder les miennes » | UX de l'import |
| PO-08 | Affichage des images | **Résolu** (ADR-018, amendé par V-07) : chargement direct depuis les CDN, repli neutre ; **couvertures MangaDex par une route relais signée du front**, mise en cache au CDN de Vercel (MangaDex impose un proxy et sert une image de remplacement aux requêtes avec un `Referer` tiers, D-45) | SRC-02, LEG-02 |
| PO-09 | Commentaire personnel sur une entrée | **Résolu** : MVP (LIST-09, H-08) | Modèle EntréeDeListe |
| PO-10 | Schéma exact du socle cedya77 (durée, studios, tags, contenu adulte) | **Vérifié** : schéma relevé par V-01 ; contenu adulte classé par tags et corrections tirées de MAL (V-02, D-39) | CAT-01, STAT-01, SRC-05 |
| PO-11 | Licences et couverture du mapping anime → TMDB (Fribb, athanasso) | **Vérifié** (V-03, 29/11) : Fribb n'a pas de licence et athanasso en recopie les identifiants TMDB. Ordre retenu : Wikidata (CC0), puis Anime-Lists, la source de Fribb, lu directement et sans licence (risque jugé faible, conditions de V-03 § 14.4, § 15), puis recherche vérifiée (ADR-017 amendé, D-41). | DISPO-01, LANG-03 |
| PO-12 | Conditions de l'API TMDB | **Vérifié** (V-03, V-09, 04/12) : cache de 6 mois au plus, y compris pour les identifiants tirés de l'API (2.4) ; mention des API Terms of Use ; usage non commercial ; dons à faire confirmer par écrit par TMDB | DISPO-01, CTR-LIC-03 |
| PO-13 | Limites de débit MangaDex et `contentRating` | **Vérifié** (V-02, 29/11) : environ 5 req/s par IP, `User-Agent` obligatoire ; défaut `contentRating` = `safe`, `suggestive`, `erotica` ; `GET /manga/{id}` non filtré → rejet par l'adaptateur (D-40, SRC-05 CA3) | SRC-05, SRC-06 |
| PO-14 | Coordonnées de Vercel Inc. ; région Paris chez Upstash | Régions décidées (ADR-022) ; Upstash vérifié : Paris indisponible, Francfort retenu (V-06) ; coordonnées de Vercel à vérifier | LEG-01, NFR-RGPD-06 |
| PO-15 | Conditions développeur Discord (stockage des données reçues) | **Vérifié** (V-09, 04/12 ; Developer Terms et Policy du 08/07/2024) : identifiant et pseudo gardés tant que le compte existe, pseudo mis à jour à chaque connexion, politique de confidentialité liée dans le portail Discord | ACC-03 |
| PO-16 | Sans e-mail, aucun canal pour prévenir les utilisateurs (incident, changement de CGU) : message dans l'app | Accepté de fait | LEG-03, futures notifications |
| PO-17 | Remplaçant de l'API publique Jikan, arrêtée le 01/10/2026 (service tiers au contrat Jikan v4 ou instance auto-hébergée) | **Résolu** : Tenrai API (ADR-029, V-08) | CAT-04, CAT-07, LANG-02, LANG-03, LEG-04 |

---

## 8. Exigences révisables

| ID | Exigences | Ce qui pourrait changer | Statut après architecture |
|---|---|---|---|
| R-01 | SYNC-01, CTR-TECH-01 | Local-first pour les comptes trop coûteux | **Confirmé** (ADR-010) |
| R-02 | SYNC-04 | Granularité de la fusion | **Tranché : par champ** (ADR-011), suppression comprise |
| R-03 | RECO-02 | Calcul serveur anonyme pour les invités | **Maintenu** (ADR-019), limitation de débit |
| R-04 | RECO-01 (manga) | Recos manga limitées au cache | **Révision appliquée** : candidats via recherche MangaDex par tags (ADR-019) |
| R-05 | DISC-05 | Classement par note MangaDex non faisable | **Écarté** (V-07) : tri par note vérifié (PO-03) |
| R-06 | IO-04 | Taux de correspondance MAL → MangaDex insuffisant | Approche ADR-017 ; repli : association manuelle + onboarding. `links.mal` est présent pour 86 à 99 % des œuvres suivies, mais pour 10 % seulement des œuvres les plus récentes de MangaDex (V-07 § 5) |
| R-07 | DISPO-01 | Mapping anime → TMDB incomplet, ou retrait d'Anime-Lists | Approche ADR-017 amendée (D-41). Sans Anime-Lists, les populaires passent de 99,5 % à 74,5 % (V-03). Repli : « disponibilités de la série », sinon « disponibilité inconnue ». |
| R-08 | SYNC-07 | Déconnexion bloquante impraticable hors-ligne | **Tranché** : déconnexion forcée possible avec export automatique (SYNC-07 CA4) |
| R-09 | CTR-TECH-06 | Fork cedya77 non pérenne ou schéma inadapté | Plan B athanasso via changement d'adaptateur |
| R-10 | CAT-07, LANG-02 | Jikan indisponible ou conditions incompatibles | **Réalisé pour l'instance publique** (arrêtée le 01/10/2026, V-02) ; **remplaçant : Tenrai API** (sans engagement de disponibilité ; PO-17, ADR-029). Repli inchangé : titre par défaut seul, pas de personnages/staff (ADR-014) ; si Tenrai disparaît, `SOURCE_JIKAN=disabled` |
| R-11 | ACC-03 | Un seul fournisseur OAuth trop limitant | Modèle prêt pour plusieurs fournisseurs / passkeys (ADR-007) |
| R-12 | DISC-06 | Tendances sans base pertinente au lancement | **Appliqué** : « Populaire » = saison en cours et précédente (anime), follows MangaDex (manga) |

---

## 9. Questions d'architecture — résolues

| ID | Question | Résolue par | Précisé dans les specs techniques |
|---|---|---|---|
| AQ-01 | Technologie local-first | ADR-010 (Dexie.js + push/pull maison) | protocole détaillé (section 5) |
| AQ-02 | Granularité de la fusion, tombstones | ADR-011 (par champ), ADR-010 (tombstones) | D-04 (purge à 90 j), D-05 (suppression champ par champ) |
| AQ-03 | Bases de données | ADR-005, ADR-006 (Postgres Supabase seul), ADR-009 (Redis Upstash) | — |
| AQ-04 | Stockage du catalogue anime | ADR-013 | D-29 (import par tables de travail) ; schéma réel à vérifier (V-01) |
| AQ-05 | Stratégie de cache | ADR-009, ADR-015 | — |
| AQ-06 | Moteur de recommandations | ADR-019 | D-10 (pondérations) |
| AQ-07 | Historique d'activité | ADR-020 (Activité au MVP) | D-16, D-25 |
| AQ-08 | Correspondance des identifiants | ADR-017 | D-08 |
| AQ-09 | Authentification | ADR-007 | D-03 (sessions) |
| AQ-10 | Licence ODbL | ADR-016 | format du fichier de modifications (section 2.4) |
| AQ-11 | Exécution en UE | ADR-022 | D-01 ; Upstash à Francfort, Vercel et Supabase à Paris (V-06) |
| AQ-12 | Traitements planifiés | ADR-024 | section 8 |
| AQ-13 | Filtrage du contenu adulte | ADR-018 | règles exactes après vérification des tags (V-02) |
| AQ-14 | Images | ADR-018 | — |
| AQ-15 | Limitation de débit | ADR-009, ADR-017 | section 4.4, D-18, D-26 |
| AQ-16 | Format d'export | ADR-021 | — |
| AQ-17 | Tests et traçabilité | ADR-026 | D-31 |

Organisation du code (non listée en v1.0) : ADR-027. Conventions de nommage : ADR-028.
