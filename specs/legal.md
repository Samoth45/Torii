> Copie de « cadre-legal » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

# Cadre légal — recherche et décisions

> Source : session « recherche » du 26/11/2026 ; mis à jour après les revues du 28/11/2026. Ce n'est pas un avis juridique : c'est une synthèse de sources publiques (CNIL, LCEN, documentation des fournisseurs).
> Lié à : [[perimetre-fonctionnel]], [[sources-de-donnees]], [[decisions-architecture]]. Copié dans le repo en `specs/legal.md` par T-100 ; sert de base à la rédaction des pages légales (T-901).

## Décisions
- **Validé** : les mentions légales affichent le **nom de l'éditeur** (l'utilisateur). Pas d'anonymat, cohérent avec un projet portfolio.
- **Validé (hébergement, voir ADR-005, ADR-008, ADR-009, ADR-022)** : front et API sur **Vercel** ; base **Postgres chez Supabase** ; **Redis chez Upstash** ; tout en **région UE** : Vercel et Supabase à Paris, Upstash à Francfort (Paris n'existe pas chez Upstash, V-06).
- **Validé** : **connexion via Discord** (scope `identify`) pour minimiser les données personnelles stockées.
- **Validé** : **aucun outil de mesure d'audience** au MVP. Le suivi de base passe par le tableau de bord Vercel. À reconsidérer si l'app prend de l'ampleur, avec une solution exemptée de consentement.
- **Validé** : **suppression automatique des comptes après 2 ans sans aucune requête authentifiée** (la synchronisation automatique compte comme une activité, ACC-07).
- **Validé (ADR-024, V-05)** : **Sentry** (suivi d'erreurs), rapports stockés en **région UE (Francfort)** et nettoyés des données personnelles. Le nettoyage se fait dans le SDK (7.6) et dans les réglages de l'organisation Sentry (IP non stockée, géolocalisation supprimée, specs 8.5).
- **Validé (ADR-023)** : **aucune sauvegarde pendant le développement** ; sauvegardes quotidiennes chiffrées mises en place **avant le lancement public** (condition de lancement).
- → **Aucun bandeau cookies nécessaire** au MVP.

## Mentions légales
- Obligatoires pour tout site public, même non professionnel. Base : LCEN, **article 1-1** depuis la loi SREN de 2024 (ce n'est plus l'article 6).
- Contenu : identité de l'éditeur (nom ; un moyen de contact) + **nom, adresse et téléphone de l'hébergeur** (Vercel Inc., coordonnées à relever sur leur site et à dater, tâche T-901).

## Cookies et traceurs
- **Cookie de session (authentification)** : exempté de consentement selon la CNIL.
- **Cookies `locale` et `theme`** : personnalisation de l'interface choisie par l'utilisateur → exemptés.
- **Stockage local du mode invité / local-first** : strictement nécessaire au service demandé par l'utilisateur → exempté selon nous (interprétation à confirmer).
- **Pas de mesure d'audience** au MVP.
- **Sentry côté navigateur** : **aucun cookie, aucun stockage local, aucun identifiant persistant** ; ni replay, ni sessions de release health. **Vérifié par V-05** : rien n'est écrit sur le terminal, même après une erreur ou un rechargement, et les identifiants techniques (`event_id`, `trace_id`) sont aléatoires et recréés à chaque page. Sentry n'entre donc pas dans le champ des traceurs soumis à consentement (lecture des textes CNIL, pas un avis juridique).
- → **Pas de bandeau cookies.** À revoir si on ajoute un jour un traceur non exempté : pub (exclue de toute façon), boutons de réseaux sociaux, analytics.
- **Si l'on ajoute de l'analytics plus tard** : choisir une solution exemptée, limitée à la mesure du site, sans recoupement ni transmission à des tiers de données non anonymes (critères CNIL ; guide de configuration Matomo disponible).

## RGPD
- **Base légale** : exécution du service (CGU) pour les comptes ; intérêt légitime pour les logs de sécurité, la limitation de débit et le suivi d'erreurs.
- **Droits des personnes** :
  - accès et portabilité → **export JSON** (déjà prévu) ;
  - effacement → **bouton « supprimer mon compte »** qui efface réellement tout ;
  - contact → une adresse dédiée dans la politique de confidentialité.
- **Minimisation** :
  - mode invité : rien côté serveur ;
  - recos invité : calcul anonyme, **ne pas logger les listes reçues** ; de même pour les éléments de liste envoyés à la résolution d'un import ;
  - connexion OAuth avec le **scope minimal** (voir plus bas) ;
  - limitation de débit : compteurs à durée de vie très courte, **IP hachée** (IP réelle du visiteur, transmise par le proxy), identifiant d'utilisateur de préférence sur les routes authentifiées ;
  - suivi d'erreurs : **pas d'IP, pas de géolocalisation, pas de contenu de liste, pas de cookie** dans les rapports **stockés** par Sentry. Sentry reçoit l'adresse IP de connexion pour acheminer le rapport et ne la conserve pas (V-05).
- **Durée de conservation** : **suppression automatique après 2 ans sans aucune requête authentifiée**, synchronisation automatique comprise (ACC-07). Elle est annoncée dans la politique de confidentialité et dans les CGU. Sans e-mail (OAuth `identify`), il n'y a pas de préavis individuel → **job planifié** de purge. Durées techniques : journal d'erreurs serveur 30 jours, exécutions des jobs 180 jours, appareils inactifs 200 jours (specs D-17).
- **Registre des traitements** : obligatoire quelle que soit la taille de l'organisme. Ici, un fichier court dans le repo (comptes, appareils synchronisés, synchronisation, journal d'activité, logs de sécurité, limitation de débit, suivi d'erreurs, recos anonymes ; **sauvegardes ajoutées au lancement public**).
- **Incident touchant des données Discord** : prévenir aussi Discord, rapidement (Developer Terms 5.c), en plus de la CNIL et des personnes quand la loi l'impose.
- **Fin de licence ou arrêt de Torii** : fin de la licence TMDB (API Terms of Use 1.D) ou arrêt → vider les clés TMDB de Redis et les informations tirées de l'API dans `anime_tmdb_links` (lignes `search`, numéros de saison convertis) ; fin des conditions Discord (Developer Terms 9.b) ou arrêt → supprimer `auth_identities` et les pseudos (V-09 E-67).
- **Sécurité (art. 32 RGPD)** : mesures proportionnées au risque, dont la capacité à rétablir les données en cas d'incident → sauvegardes quotidiennes chiffrées, restauration testée chaque mois, **en place avant l'ouverture à de vrais utilisateurs** (ADR-023). Avant cela, la base ne contient que des données de test.
- **Référence** : Guide RGPD du développeur de la CNIL — https://www.cnil.fr/fr/guide-rgpd-du-developpeur

## Sous-traitants (à lister dans la politique de confidentialité et le registre)
Un **sous-traitant** est un prestataire qui traite des données personnelles **pour le compte** de l'éditeur. Il faut le déclarer, s'appuyer sur son contrat de traitement (DPA) et choisir une région UE quand c'est possible.

| Sous-traitant | Rôle | Données personnelles concernées | Région |
|---|---|---|---|
| **Vercel** | hébergement du front, de l'API et des cron jobs | requêtes, IP dans les logs, cookies de session en transit | DPA + certification EU-US DPF ; fonctions en UE (Paris ou Francfort) |
| **Supabase** | base Postgres | comptes (identifiant Discord, pseudo), appareils synchronisés, listes, journal d'activité, sessions | UE (Paris de préférence) |
| **Upstash** | Redis : cache + limitation de débit | compteurs de limitation de débit (identifiant d'utilisateur ou IP hachée) ; le cache ne contient que des données publiques | UE (Francfort) ; le trafic peut entrer par un point d'entrée Upstash hors de la région (Londres, mesuré depuis un poste local et depuis Vercel `cdg1`), en TLS, les données restant stockées à Francfort (V-06 § 3.1). DPA d'avril 2025 : Upstash, Inc. (États-Unis), transferts encadrés par le EU-U.S. Data Privacy Framework, avec les CCT (modules 2 et 3) en secours, droit irlandais. Sous-traitants d'Upstash, dont des fournisseurs d'IA aux États-Unis (Anthropic, OpenAI, OpenRouter) ; changements annoncés sur trust.upstash.com (inscription : 8.6) |
| **Sentry** | suivi d'erreurs (front et API) | traces techniques d'erreurs, **nettoyées** de toute donnée personnelle (pas d'IP ni de géolocalisation stockées, pas de contenu utilisateur) ; l'IP de connexion est reçue pour l'acheminement, sans être conservée | rapports en UE (Francfort). Comptes et réglages aux États-Unis. DPA du 29/05/2024 : transferts encadrés par le EU-U.S. Data Privacy Framework, avec les CCT en secours. Sous-traitants de Sentry, dont des fournisseurs d'IA aux États-Unis : fonctions d'IA désactivées (V-05) |
| **GitHub** *(à partir du lancement public, ADR-023)* | stockage des sauvegardes **chiffrées** de la base (dépôt privé) | copie chiffrée de la base | — (données illisibles sans la clé) |

- **Discord** n'est **pas** un sous-traitant : c'est un **responsable de traitement distinct** (l'utilisateur s'authentifie chez lui), à mentionner comme tel.
- **Destinataires techniques à mentionner** : les **CDN d'images du socle anime et de TMDB** reçoivent l'adresse IP du visiteur, car ces images sont chargées directement depuis leurs serveurs (ADR-018). Les **couvertures MangaDex** passent par notre hébergeur (Vercel, route relais) : MangaDex ne reçoit que l'adresse de Vercel, jamais celle du visiteur (ADR-018 amendé, V-07).

## Hébergement : précisions
- **Vercel** :
  - société américaine, **certifiée EU-US Data Privacy Framework (DPF)** : c'est un mécanisme valide de transfert de données de l'UE vers les États-Unis ;
  - publie un **DPA** (Data Processing Addendum) dans lequel elle agit comme sous-traitant ;
  - reste soumise au droit américain (CLOUD Act) : acceptable pour des données non sensibles comme les nôtres.
- **Services via la Vercel Marketplace** (Supabase) : ils sont hébergés par le fournisseur lui-même, pas par Vercel. Vercel gère seulement la création, la facturation et les variables d'environnement. On **choisit la région** à la création → **région UE**.
- **Upstash** : compte et base créés **directement sur upstash.com** (offre gratuite, facturation Upstash), pas via la Marketplace ; région Francfort ; variables posées à la main dans Vercel (D-44, V-06).
- **Fonctions serverless Vercel** : région d'exécution configurée en UE (possible sur l'offre gratuite, une seule région). Les logs Vercel (IP, etc.) sont couverts par le DPA et le DPF.

## Connexion via Discord (et autres fournisseurs OAuth)
- **Scope `identify` seul** : on reçoit l'identifiant Discord, le nom d'utilisateur (`username`, `discriminator`), le nom affiché (`global_name`), l'avatar et quelques champs de profil facultatifs (`locale`, `mfa_enabled`, `flags`, bannière, couleur…). **Pas d'e-mail** (il faut le scope `email` pour l'avoir). On ne garde que l'identifiant et le pseudo (`global_name`, sinon `username`), recopié à chaque connexion ; aucun jeton (V-09 § 4.1, § 4.2).
- Discord recommande lui-même de ne demander que les scopes nécessaires.
- **Avantages** : pas de mot de passe à stocker ou sécuriser, très peu de données personnelles. On stocke uniquement l'identifiant du fournisseur + un pseudo.
- **Conditions développeur de Discord** (Developer Terms et Developer Policy, en vigueur depuis le 08/07/2024, V-09) :
  - données utilisées pour la seule connexion ; ni profilage, ni vente, ni communication à des régies ou courtiers ; partage limité aux prestataires (engagés par écrit, DPA), à la loi et aux demandes de l'utilisateur (export) ;
  - conservation tant que le compte existe ; suppression quand l'utilisateur le demande (ACC-06, contact), après 2 ans d'inactivité (ACC-07), à la demande de Discord ou à l'arrêt de Torii ;
  - **politique de confidentialité liée dans le portail Discord**, pour l'appli de test et pour l'appli de prod ;
  - retrait de l'autorisation ou suppression du compte Discord : aucun événement fiable pour une simple connexion OAuth, aucune obligation de supprimer ; la politique de confidentialité dit que cela ne supprime pas le compte Torii ;
  - application non destinée aux moins de 13 ans (ou à l'âge minimum du pays) ; contenu pour adultes réservé aux majeurs (PREF-02 CA1).
- **Marque Discord** : bouton « Se connecter avec Discord » / « Sign in with Discord » avec le logo officiel non modifié ; aucun autre emprunt au style de Discord ; « discord » jamais dans le nom ni le domaine de Torii ; rien ne doit suggérer un partenariat (charte de marque, Developer Terms 8.b ; V-09 § 4.6).
- **Contrepartie de l'absence d'e-mail** :
  - impossible de prévenir un utilisateur (suppression pour inactivité, incident de sécurité, changement des CGU) ;
  - la récupération de compte passe entièrement par le fournisseur.
- **Autres options à explorer** (architecture) :
  - plusieurs fournisseurs (GitHub, Google…) liés à un même compte ;
  - **passkeys (WebAuthn)** : connexion sans aucun tiers et sans mot de passe ; on ne stocke qu'une clé publique.

## Pages à prévoir dans l'app
- Mentions légales.
- Politique de confidentialité (traitements, bases légales, durée de 2 ans sans requête authentifiée, sous-traitants, destinataires techniques, fournisseur OAuth, droits, contact). Paragraphe « Connexion via Discord » : accès `identify` seul, données transmises par Discord et données gardées, Discord responsable distinct, modification ou suppression (bouton, contact), retrait de l'accès dans Discord sans effet sur le compte Torii, signalement d'un problème par l'adresse de contact (V-09 § 5.3). Son URL est saisie dans le portail Discord de chaque appli (Developer Terms 5.a).
- CGU (simples tant qu'il n'y a pas de social) : la création d'un compte suppose de remplir les conditions d'âge de Discord ; aucune publicité ni fonction payante ; dons seulement après accord écrit de TMDB.
- Sources et attributions (socle anime cedya77 et manami-project sous ODbL, TMDB avec son logo et sa mention (textes : V-09 § 5.1), JustWatch (V-09 § 5.2), mention de non-affiliation à Discord (V-09 § 5.3), JustWatch, MyAnimeList via Tenrai API (non affilié à l'un ou l'autre ; texte : V-08 § 9.3), MangaDex, Wikidata, Anime-Lists/anime-lists et ScudLee/anime-lists, dont il est issu). Pour Anime-Lists : « utilisés sans licence explicite, retirés sur simple demande » (V-03 § 14.4).

## Check-list légale du lancement public
- Sauvegardes en place et restauration testée (ADR-023).
- GitHub ajouté aux sous-traitants et « sauvegardes » au registre.
- Pages légales en ligne et à jour (mentions, confidentialité, CGU, sources).
- DPA vérifiés (Vercel, Supabase, Upstash, Sentry, GitHub), y compris l'engagement écrit de n'utiliser les données Discord que pour Torii (Developer Terms 12.a) ; chiffrement au repos de Supabase vérifié (Developer Terms 5.c).
- URL de la politique de confidentialité saisie dans le portail de l'appli Discord de prod.
- Pas de dons sans accord écrit de TMDB (V-09 § 3.4).
- Usage d'Anime-Lists/anime-lists réévalué (V-03 § 14.4, C6) : projet toujours non commercial, aucune objection d'un mainteneur, aucune licence publiée entre-temps.

## Plus tard (phase social)
- Les reviews et contenus publics font de l'app un **hébergeur de contenus d'utilisateurs** : il faudra un système de signalement, de la modération et des CGU renforcées (LCEN, DSA).
- Événement Discord `APPLICATION_DEAUTHORIZED` (retrait de l'autorisation) : examiné par V-09, **non retenu** (envoi non garanti pour une simple connexion OAuth ; supprimer des listes sans geste explicite de l'utilisateur surprendrait plus qu'il ne protège).

## À vérifier
- Coordonnées exactes de Vercel Inc. pour les mentions légales (T-901).
- *(Région Upstash et DPA d'Upstash relevés par V-06 : Francfort, DPA d'avril 2025. DPA de Sentry relevé et configuration navigateur sans traceur vérifiée par V-05.)*
- *(Conditions développeur de Discord relues par V-09, 04/12/2026.)*
