> Copie de « specs-techniques, en-tête » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

# Specs techniques — Torii (projet « Remake AniList »)

> Version 1.5 — 28/11/2026
> Entrées : [[cahier-des-charges]] v1.3 (exigences, IDs), [[decisions-architecture]] (ADR-001 à 028), [[design-front]] (design system + maquettes).
> Ce document décrit **comment** implémenter le MVP. Quand il précise ou amende un ADR, c'est signalé dans la section 1 (« D-xx ») et reporté dans [[decisions-architecture]].
> **Langue** (ADR-028) : la documentation et l'interface sont en français ; **tout identifiant de code est en anglais** (tables, colonnes, valeurs d'énumération, endpoints, codes d'erreur, types, fonctions, fichiers, clés de traduction). Correspondance des termes métier : glossaire, section 0.2.
> **Source de vérité** (D-32) : à partir de la tâche **T-100**, ce document est copié dans le repo (`specs/tech/`, un fichier par section) et c'est **la copie du repo qui fait foi** ; ce document du projet Claude est alors figé.

| Version | Changements |
|---|---|
| 1.0 | Première version |
| 1.1 | Section « Versions », proxy Next.js 16, Postgres 17 |
| 1.2 | Versions revérifiées une par une (Vitest 5, TypeScript 7, pnpm 12, NestJS 12.6…) ; identifiants en anglais + glossaire (ADR-028) ; token `status-repeating` |
| 1.3 | Revue du 28/11 : suppression champ par champ (D-05), origine des opérations et activité (D-25), IP réelle derrière le proxy (D-26), tokens `brand-*` (D-27), recette stable (D-28), import du socle par tables de travail (D-29), `packages/db` et import dans `apps/jobs` (D-30), traçabilité stricte par tâche (D-31), chemins des specs dans le repo (D-32), pull sans limitation de débit, tags des manga dans les recos invité, corrections mineures |
| 1.5 | Nom **Torii** et domaine gratuit en `vercel.app` (D-37) : recette, origines et redirections Discord adaptées ; identifiants techniques renommés (`torii` au lieu de `remake`) |
| 1.4 | Seconde revue du 28/11 : dépôt créé dès T-100 et copie de tous les docs + dossier `design/` (D-32) ; traçabilité par tâche praticable (D-31 : flux de branches, grammaire, test ajouté par la PR, actif à partir de T-109) ; IP via `ipAddress()` (D-26) ; aperçus de PR sur l'API de recette sans connexion (D-28) ; Wikidata en « Plus tard » (D-33) ; onboarding (D-34) ; IDF des tags manga (D-35) ; découpage des lots par taille (D-36) ; rattachement, fusion et scission à l'import (6.5) ; RLS sur `works` ; push sans boucle infinie (5.2) ; purge des résumés de manga ; sauvegardes hors de `apps/jobs` ; corrections mineures |

## Sections
- `00-versions.md`
- `01-decisions.md`
- `02-data-model.md`
- `03-local-storage.md`
- `04-api.md`
- `05-sync-protocol.md`
- `06-backend.md`
- `07-frontend.md`
- `08-operations.md`
- `09-environment.md`
- `10-traceability.md`
- `11-adr-deviations.md`
