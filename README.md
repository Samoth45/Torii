<p align="center"><img src="design/logo/torii-mark.svg" width="72" alt=""></p>

# Torii

Application web de suivi d'anime et de manga, inspirée d'AniList : listes, progression, statistiques, recommandations et « où regarder / où lire ». Local-first (utilisable sans compte, synchronisée avec un compte), en français et en anglais, sans publicité.

Projet personnel et vitrine, développé en **Spec-Driven Development** avec Claude Code : chaque changement part d'une tâche du backlog et des exigences qu'elle couvre.

## Où lire les specs

| Quoi | Où |
|---|---|
| Exigences (cahier des charges) | [`specs/requirements.md`](specs/requirements.md) |
| Backlog (tâches T-xxx, vérifications V-xx) | [`specs/backlog.md`](specs/backlog.md) |
| Specs techniques, une section par fichier | [`specs/tech/`](specs/tech/) |
| Décisions d'architecture | [`specs/adr/`](specs/adr/) |
| Glossaire métier → noms dans le code | [`specs/glossary.md`](specs/glossary.md) |
| Design system (tokens, composants, logo) | [`design/`](design/) |
| Cadre légal, sources de données, périmètre | [`specs/legal.md`](specs/legal.md), [`specs/data-sources.md`](specs/data-sources.md), [`specs/scope.md`](specs/scope.md) |
| Comptes rendus des vérifications | [`docs/verifications/`](docs/verifications/) |

Ces documents font foi : toute évolution passe par une modification de `specs/` dans la même PR.

## Stack prévue

Next.js 16 · NestJS 12 · PostgreSQL 17 (Supabase) · Redis (Upstash) · Drizzle · Dexie · Tailwind CSS + shadcn/ui · Vercel · monorepo pnpm + Turborepo.

## État

Phase de mise en place (jalon M0 : vérifications). Le code arrive avec les tâches T-101 et suivantes.

## Licence

Le code et la documentation sont sous licence **MIT** (voir [`LICENSE`](LICENSE)), avec les exceptions suivantes :

- **Nom et logo** : le nom « Torii » et le logo (fichiers de `design/logo/` et toute reprise du symbole) ne sont pas couverts par la licence MIT. Ils restent la propriété de l'auteur et ne peuvent pas être réutilisés pour un autre projet sans son accord.
- **Données des sources** : le catalogue anime provient de [cedya77/anime-offline-database](https://github.com/cedya77/anime-offline-database) et de manami-project, sous licence ODbL 1.0 / DbCL 1.0. Il n'est pas inclus dans ce dépôt : il est importé à l'exécution. Le fichier de modifications que nous publions (`modifications.jsonl`) est lui aussi sous **ODbL 1.0**.
- **Réponses enregistrées pour les tests** (fixtures de MangaDex, TMDB, Jikan/MyAnimeList) : ces extraits restent la propriété de leurs sources et soumis à leurs conditions d'utilisation. Ils ne servent qu'aux tests automatisés et ne sont pas couverts par la licence MIT.
