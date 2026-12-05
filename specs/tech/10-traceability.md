> Copie de « specs-techniques, section 10 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 10. Traçabilité
- Chaque test porte l'identifiant dans son nom : `it('[SYNC-04] latest score wins', …)` ; plusieurs possibles (`[SYNC-05][LIST-04]`). Descriptions de tests en anglais (ADR-028).
- **Exigence ou décision** (convention du 05/12/2026, T-106) : un test qui vérifie une exigence porte l'identifiant de cette exigence. Un test qui vérifie une décision technique porte l'identifiant de cette décision, `[D-xx]` (`01-decisions.md`) ou `[ADR-xxx]` : par exemple `[ADR-027] transaction port rolls back on exception`. On choisit la décision la plus juste. On n'étiquette jamais un test avec une exigence qu'il ne vérifie pas, même pour satisfaire le contrôle par tâche.
- **Comptage** : la traçabilité ne compte que les identifiants d'exigences (ceux de `requirements.json`). Les étiquettes `D-xx` et `ADR-xxx` sont reconnues et ignorées, sans erreur. Un test qui ne porte qu'elles ne couvre aucune exigence. Chaque identifiant contrôlé d'une tâche doit donc avoir au moins un vrai test.
- `pnpm requirements` extrait de `specs/requirements.md` les identifiants **MVP** → `specs/requirements.json`.
- `pnpm traceability` lit les rapports JSON de Vitest, Storybook et Playwright → `traceability.md` (artefact CI). Deux contrôles (D-31) :
  - **par tâche** (bloquant **à partir de T-109**) : la tâche est déduite du nom de branche `task/T-xxx-…` ; pour chaque identifiant contrôlé de sa ligne « Exigences », la PR doit **ajouter ou modifier au moins un test** dont le nom porte cet identifiant (diff de la PR), et ce test doit passer ;
  - **global** : échec si une exigence MVP n'a aucun test — en avertissement jusqu'à M10, bloquant ensuite (`--strict`, T-1003).
- **Branches non contrôlées** : `dependabot/*`, `staging` (PR `staging` → `main`), `main`, et les branches `task/V-xx-…` (vérifications sans code). Toute autre branche qui n'est pas `task/T-xxx-…` échoue.
- **Grammaire de la ligne « Exigences »** du backlog :
  - `ID` seul (ex. `SYNC-04`) : contrôlé ;
  - `ID (prép.)` : la tâche prépare l'exigence, son test arrive dans une tâche ultérieure → non contrôlé ;
  - `ID (revue)` : vérifiée en revue → non contrôlé, doit figurer dans `review-requirements.json` ;
  - `ID (CAn)` : contrôlé (l'annotation précise le critère visé) ;
  - `CTR-*` et la mention « prépare … » des tâches V-xx : ignorés ;
  - toute autre forme fait échouer le script (pas de format libre).
- **`specs/review-requirements.json`** : exigences vérifiées en revue (avec le lien vers la revue) **et tests exécutés hors de `ci.yml`** (test lent sur la release réelle, workflow mensuel, test de fumée après déploiement), avec le workflow qui les exécute.
