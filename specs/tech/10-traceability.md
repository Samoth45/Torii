> Copie de « specs-techniques, section 10 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 10. Traçabilité
- Chaque test porte l'identifiant dans son nom : `it('[SYNC-04] latest score wins', …)` ; plusieurs possibles (`[SYNC-05][LIST-04]`). Descriptions de tests en anglais (ADR-028).
- **Exigence ou décision** (convention du 05/12/2026, T-106) : un test qui vérifie une exigence porte l'identifiant de cette exigence. Un test qui vérifie une décision technique porte l'identifiant de cette décision, `[D-xx]` (`01-decisions.md`) ou `[ADR-xxx]` : par exemple `[ADR-027] transaction port rolls back on exception`. On choisit la décision la plus juste. On n'étiquette jamais un test avec une exigence qu'il ne vérifie pas, même pour satisfaire le contrôle par tâche.
- **Comptage** : la traçabilité ne compte que les identifiants d'exigences (ceux de `requirements.json`). Les étiquettes `D-xx` et `ADR-xxx` sont reconnues et ignorées, sans erreur. Un test qui ne porte qu'elles ne couvre aucune exigence. Chaque identifiant contrôlé d'une tâche doit donc avoir au moins un vrai test.
- `pnpm requirements` extrait de `specs/requirements.md` les identifiants **MVP** → `specs/requirements.json` (fichier généré, jamais modifié à la main).
  - **Règle d'extraction** (T-108) : exigence fonctionnelle dont la priorité commence par « MVP » (variantes comprises : non bloquant, révisable…), plus toutes les NFR-*. Exclues : « Plus tard », exigences retirées, CTR-*. La règle des NFR s'appuie sur la phrase écrite en tête de la section 4 du cahier (« Toutes les exigences non fonctionnelles (NFR-*) s'appliquent au MVP. ») : sans elle, le script échoue.
  - Le script affiche le total (130 au 05/12/2026 : 88 fonctionnelles, 42 NFR) et le compare à la « Matrice de couverture » de `specs/backlog.md`. Tout écart est listé et fait échouer le script.
  - `pnpm traceability` échoue si `requirements.json` ne correspond plus au cahier (relancer `pnpm requirements`).
- `pnpm traceability` lit les rapports JSON de Vitest, Storybook et Playwright → `traceability.md` (artefact CI). Deux contrôles (D-31) :
  - **Rapports** (T-108) : chaque package écrit `test-results/vitest.json` (`pnpm test`) et `test-results/vitest-integration.json` (`pnpm test:integration`), avec l'emplacement de chaque test (`includeTaskLocation`). Les tests de stories passent par Vitest et suivent le même format. Le lecteur des rapports Playwright arrive avec les tests de bout en bout. La matrice est écrite dans `test-results/traceability.md`.
  - **Étiquettes** : le nom de chaque test commence par des étiquettes `[ID]`. Une étiquette qui n'est ni une exigence de `requirements.json` ni une décision (`D-xx`, `ADR-xxx`), ou un test sans étiquette, fait échouer le script.
  - **« Ajouté ou modifié »** : une ligne du test (de sa ligne de départ jusqu'au test suivant du fichier) change dans `git diff` entre la base de fusion avec `origin/staging` (option `--base`) et l'arbre de travail. Un fichier non suivi par git compte entièrement. Le contrôle donne donc le même résultat avant un commit et en CI.
  - **Tests d'intégration** : ils ne sont pas dans `pnpm check`. Si le seul test d'un identifiant est un test d'intégration, lancer `pnpm test:integration` avant `pnpm traceability`, sinon le contrôle échoue (le message le signale).
  - **Branche** : `--branch`, sinon `GITHUB_HEAD_REF` dans une PR, sinon la branche courante.
  - **par tâche** (bloquant dans `pnpm check` depuis T-108, en CI **à partir de T-109**) : la tâche est déduite du nom de branche `task/T-xxx-…` ; pour chaque identifiant contrôlé de sa ligne « Exigences », la PR doit **ajouter ou modifier au moins un test** dont le nom porte cet identifiant (diff de la PR), et ce test doit passer ;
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
  - **Format** (T-108) : `{ "reviews": [{ "id", "task", "link" }], "externalTests": [{ "id", "test", "file", "workflow" }] }`. `test` est le nom complet du test, étiquette comprise.
  - Une exigence `(revue)` de la tâche doit figurer dans `reviews`. Une entrée `reviews` ou `externalTests` couvre l'exigence dans la matrice globale.
  - Contrôle par tâche : un test de `externalTests` couvre un identifiant contrôlé si la branche modifie son fichier et que ce fichier contient le nom du test.
