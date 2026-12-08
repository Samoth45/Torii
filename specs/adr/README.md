> Copie de « decisions-architecture, introduction » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

# Décisions d'architecture (ADR)

> Session « recherche », à partir du 26/11/2026 ; amendements de la session « synthèse » du 28/11/2026 et de la revue du 28/11/2026.
> Entrée : [[cahier-des-charges]]. Chaque décision référence les exigences (ID) et les questions d'architecture (AQ-xx) qu'elle traite. Détail d'implémentation : [[specs-techniques]] (décisions D-xx).
> Format : contexte → options → décision → justification → conséquences. Statuts : **Accepté** / **Proposé** / **Remplacé par ADR-xxx** ; **Amendé (date)** quand les specs ont modifié une partie de la décision.
> Contrainte budgétaire : **offres 100 % gratuites** (Vercel Hobby, Supabase Free, Upstash Free, GitHub Actions, Sentry Developer).
> À la tâche T-100, ces ADR sont copiés dans le repo (`specs/adr/ADR-NNN.md`) et c'est la copie du repo qui fait foi.

## Plan de traitement
1. **Fondations** — stack, repo, hébergement, base de données, cache, authentification (AQ-03, AQ-09) ✅
2. **Local-first et synchronisation** (AQ-01, AQ-02) ✅
3. **Données et sources** (AQ-04, AQ-05, AQ-08, AQ-10, AQ-13, AQ-14, AQ-15) ✅
4. **Fonctionnalités avancées** (AQ-06, AQ-07, AQ-16) ✅
5. **Exploitation** (AQ-11, AQ-12, AQ-17, sauvegardes) ✅
6. **Organisation du code back** (ADR-027) ✅
7. **Conventions de nommage** (ADR-028) ✅

**Architecture complète : 29 décisions acceptées** (ADR-029 ajouté par V-08, 03/12/2026). Cahier v1.3, [[specs-techniques]] v1.4 et [[backlog]] v1.2 rédigés et revus deux fois ; prochaine étape : T-100 (dépôt et copie des docs), puis jalon M0 (vérifications).

## Vue d'ensemble (architecture complète)
- **Navigateur** : Next.js + **Dexie.js** (IndexedDB) = stockage local de la liste, des préférences et du journal d'activité, file d'opérations à synchroniser, état des imports. Images chargées directement depuis les CDN des sources, sauf les couvertures MangaDex, servies par une route relais du front (ADR-018, amendement V-07). Sentry (erreurs front, sans cookie).
- **Vercel** (région Paris) : projet `web` (Next.js) + projet `api` (NestJS), même domaine via le proxy Next.js (`proxy.ts`) qui ajoute un secret et l'IP du visiteur ; cron Vercel quotidien (purges, production uniquement). Recette stable sur la branche `staging`.
- **Supabase** (région Paris) : Postgres 17 seul, schéma `app`, accès via **Drizzle** (`packages/db`). Socle anime (tables séparées), nos ajouts, données utilisateurs, minimum durable pour les manga des listes, tables de supervision (`job_runs`, `server_errors`).
- **Upstash** (UE, Francfort) : Redis (cache des sources, cache des recos, limitation de débit entrante et sortante).
- **GitHub Actions** : CI/CD (tests, migrations, déploiement), import hebdomadaire du socle anime (`apps/jobs`), contrôle quotidien des jobs ; sauvegardes à partir du lancement public.
- **Sentry** (région UE) : suivi d'erreurs front et API.
- **Sources** : cedya77/anime-offline-database (socle anime), MangaDex (manga, proxy), TMDB (« Où regarder » + synopsis FR), Jikan via **Tenrai API** (titres, synopsis EN, personnages, staff ; ADR-029). Wikidata : plus tard (specs D-33), sauf pour la correspondance anime → TMDB, avec Anime-Lists/anime-lists utilisé sans licence (ADR-017, amendement V-03, specs D-41).
- **Discord** : fournisseur OAuth (scope `identify`).
- **Code** : domaine pur dans `packages/domain` (partagé client/serveur), accès aux données dans `packages/db`, back hybride hexagonal / en couches, CQRS léger (ADR-027) ; identifiants en anglais (ADR-028).

## Impacts répercutés dans le cahier des charges
**v1.1 (28/11/2026)**, tous reportés :
- **LANG-02** reformulée : « titre par défaut » au lieu de « romaji garanti » (ADR-014).
- **Entité Activité** passée au MVP ; STAT-04 s'appuie dessus (ADR-020).
- **IO-05** : l'export contient le journal d'activité (ADR-021).
- **PO-06** (recos collaboratives) : reporté en « Plus tard », RECO-05 (ADR-019).
- **NFR-RGPD-05** (registre) : journal d'activité, suivi d'erreurs ; sauvegardes au lancement public. **NFR-RGPD-06** : Paris de préférence, sinon Francfort (ADR-022).
- **NFR-MAINT-01** : identifiant d'exigence dans le nom des tests, matrice en CI (ADR-026).
- **NFR-OPS-02/03** : sauvegardes = condition du lancement public, check-list (ADR-023).
- **NFR-MAINT-04/05**, **NFR-I18N-04** : règles de dépendances vérifiées en CI, codes d'erreur stables traduits côté client (ADR-027).

**v1.2 (revue du 28/11/2026)**, tous reportés :
- **SYNC-04 CA4** : suppression et modification concurrentes convergent (ADR-011).
- **STAT-04 CA4** : un import ou un transfert invité → compte n'ajoute pas d'activité (ADR-020).
- **NFR-SEC-03** : limitation par IP réelle du visiteur (ADR-004, ADR-009).
- **NFR-MAINT-01** : contrôle par tâche dès le début, matrice globale bloquante au lancement (ADR-026).
- **LIST-02** : libellés « en revisionnage / en relecture ».

---

## Questions ouvertes — toutes tranchées (28/11/2026)
| Question | Décision | Où |
|---|---|---|
| Région Paris chez Upstash | Paris indisponible chez Upstash : **Francfort** ; Vercel et Supabase restent à Paris (V-06) | D-01, ADR-022 |
| Protection de l'adresse `vercel.app` de l'API | proxy Next.js + en-tête secret + guard ; IP du visiteur transmise | D-02, D-26, ADR-004 |
| Durée et renouvellement des sessions | 30 j glissants, plafond 180 j | D-03, ADR-007 |
| Délai de purge des tombstones | 90 jours | D-04, ADR-010 |
| Déconnexion si la sync échoue | 3 tentatives, puis choix avec export automatique | D-15, SYNC-07 CA4 |
| Suppression vs modification plus récente | suppression champ par champ, convergente quel que soit l'ordre | D-05, ADR-011 |
| Pondérations du scoring des recos | fixées | specs 6.4 |
| `neverthrow` vs `Result` maison ; outil de règles de dépendances | `Result` maison ; dependency-cruiser | D-11, D-12 |
| Tâches de vérification au démarrage | jalon 0 du backlog | [[backlog]] |
