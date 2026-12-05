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

## Environnement de développement

Le développement se fait dans un **dev container** (`.devcontainer/`, décision D-46) : Node 26, pnpm, GitHub CLI et Claude Code y sont installés. Cet environnement fait foi : les commandes `pnpm` se lancent dans le conteneur, jamais sur la machine hôte.

**Prérequis** : Docker (Docker Desktop sous Windows, avec le moteur WSL 2), VS Code et l'extension Dev Containers.

**Ouvrir le projet**

1. Sous Windows, cloner le dépôt **dans le système de fichiers WSL 2** (par exemple `~/dev/torii` dans Ubuntu), pas sur un disque Windows (`C:\`, `D:\`) : le dépôt est monté dans le conteneur au même chemin que sur l'hôte, ce dont les tests d'intégration (T-105) ont besoin.
2. Ouvrir ce dossier dans VS Code depuis WSL (`code .`), puis lancer **« Dev Containers: Reopen in Container »** et choisir la configuration **« Torii »**.
3. À la création, le conteneur lance `pnpm install`. Vérifier ensuite que tout passe :

   ```sh
   pnpm build && pnpm check
   ```

**Se connecter (une seule fois)** : la configuration de Claude Code et celle de GitHub CLI sont gardées dans des volumes Docker et survivent à la reconstruction du conteneur.

- Claude Code : lancer `claude` dans le terminal du conteneur et suivre la connexion.
- GitHub CLI : `gh auth login`.

**Pare-feu sortant** : désactivé par défaut. Pour lancer Claude Code sans demande de permission, rouvrir le projet avec la configuration **« Torii (firewall) »** (« Dev Containers: Reopen in Container », puis ce choix) : même image et mêmes volumes, mais seules les adresses de `.devcontainer/allowed-domains.txt` (et GitHub) sont joignables. Après une modification de cette liste, reconstruire le conteneur (« Dev Containers: Rebuild Container »).

## État

Jalon M1 (socle technique) : le monorepo pnpm + Turborepo est en place (T-101), avec des squelettes d'apps et de packages ; le code arrive avec les tâches suivantes.

## Licence

Le code et la documentation sont sous licence **MIT** (voir [`LICENSE`](LICENSE)), avec les exceptions suivantes :

- **Nom et logo** : le nom « Torii » et le logo (fichiers de `design/logo/` et toute reprise du symbole) ne sont pas couverts par la licence MIT. Ils restent la propriété de l'auteur et ne peuvent pas être réutilisés pour un autre projet sans son accord.
- **Données des sources** : le catalogue anime provient de [cedya77/anime-offline-database](https://github.com/cedya77/anime-offline-database) et de manami-project, sous licence ODbL 1.0 / DbCL 1.0. Il n'est pas inclus dans ce dépôt : il est importé à l'exécution. Le fichier de modifications que nous publions (`modifications.jsonl`) est lui aussi sous **ODbL 1.0**.
- **Réponses enregistrées pour les tests** (fixtures de MangaDex, TMDB, Jikan/MyAnimeList) : ces extraits restent la propriété de leurs sources et soumis à leurs conditions d'utilisation. Ils ne servent qu'aux tests automatisés et ne sont pas couverts par la licence MIT.
