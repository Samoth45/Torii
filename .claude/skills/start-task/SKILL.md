---
name: start-task
description: Start or resume a backlog task (T-xxx or V-xx) - read only what the task needs, plan, test first, finish with the definition of done.
---

# Start or resume a backlog task

## 1. Check the environment

- `echo $DEVCONTAINER` must print `true` (dev container, specs D-46). Otherwise stop and ask:
  never run `pnpm` on the host.
- `git status` must be clean, or hold only the work of this task.

## 2. Read only what the task needs

1. Find the task in `specs/backlog.md` (search `### T-xxx`) and read that section only:
   objective, "Exigences", "Réf.", "CA", "Tests", "Dépend de".
2. For each ID of the "Exigences" line, read its entry in `specs/requirements.md` (search the ID).
   Line grammar (specs/tech/10-traceability.md):
   - `ID` or `ID (CAn)`: **controlled**, the PR must add or modify a test named with this ID;
   - `ID (prép.)`: the task prepares it, its test comes later: not controlled;
   - `ID (revue)`: checked in review, listed in `specs/review-requirements.json`: not controlled;
   - `CTR-*`: ignored. Any other form is a backlog error: stop and ask.
3. Read only the references of the "Réf." line: `D-xx` rows of `specs/tech/01-decisions.md`,
   `specs/adr/ADR-NNN.md`, the named sections of `specs/tech/NN-*.md`, `V-xx` notes in
   `docs/verifications/` (only the § cited).
4. A task that builds or changes a screen: also read its mockup in `design/screens/` (README there),
   even when the "Réf." line does not cite it. Mockup, task and specs disagree: stop and ask.
5. Check that every task of "Dépend de" is merged into `staging`:
   `git log origin/staging --oneline --grep T-xxx`. If one is missing, stop and ask.

## 3. Branch

- `git fetch origin && git switch -c task/T-xxx-<short-slug> origin/staging`
  (`task/V-xx-<slug>` for a verification). One task = one branch = one PR to `staging`.
- To resume, switch to the existing branch and read `git log origin/staging..HEAD`.
- To fix a task already merged into `staging`: `fix/T-xxx-<slug>` from `origin/staging` (no task
  check, specs 10). A new need is a new backlog task, never a `fix/` branch.

## 4. Plan

- List the files to create or change, per app/package; read the CLAUDE.md of each zone you touch.
- List the tests: one per controlled ID at least, with the names given in the task's "Tests" line.
- If the task, the specs and the code disagree, or a business rule is missing: stop and ask.
- New versions: `npm view <pkg> dist-tags`, latest stable, exact pin (specs 0.1).

## 5. Tests first, then code

- Write the tests named `[ID] description in English`, see them fail, then implement.
- Run the narrowest command while working: `pnpm --filter @torii/<name> test`.

## 6. Definition of done

- `pnpm check` passes in the container (lint, dependency rules, types, unit tests, traceability).
  Integration, story and e2e tests too when the task touches them.
- Every controlled ID has a test added or modified by the branch (`git diff origin/staging -- '*.test.*'`).
- Specs updated in the same branch when the work reveals a gap or a decision (`specs/`, new `D-xx`).
- New environment variables in `.env.example` and the env schema; new personal data in
  `docs/processing-register.md` (T-902) and the privacy page.
- Last task of a milestone (see the milestone table in `specs/backlog.md`): update the milestone
  status in the "Avancement" table of `README.md` in the same branch.
- `git status` clean; no secret, `.env` or real source response committed.

## 7. PR description (only when asked to open the PR)

- Task and requirements covered (controlled, `(prép.)`, `(revue)`), with the test names.
- Deviations from the specs and the spec changes made.
- Versions adopted and anything checked by hand.

## V-xx tasks

No production code. Produce `docs/verifications/V-xx.md` (findings, sources consulted, date,
consequences) and the spec changes; data and throwaway scripts go to `docs/verifications/`.
No traceability check on `task/V-xx-…` branches.
