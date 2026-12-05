---
paths:
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "**/*.stories.tsx"
  - "e2e/**"
  - "**/test/**"
---

- Test names start with the ID(s) of what they verify. A requirement test carries the requirement ID:
  `[LIST-04] score must be an integer between 1 and 10`. A test of a technical decision carries the
  decision ID, `[D-xx]` or `[ADR-xxx]`: `[ADR-027] transaction port rolls back on exception`. Never tag
  a test with a requirement it does not verify. Descriptions in English. Traceability counts
  requirement IDs only (`D-xx` / `ADR-xxx` tags are ignored): every controlled requirement of the
  current task needs at least one test that really verifies it, added or modified by the PR (CI
  checks it from the branch name `task/T-xxx-…`, from T-109). A test that runs outside `ci.yml` is
  declared in `specs/review-requirements.json` with the workflow that runs it.
- Unit tests live next to the code (`src/**/*.test.ts`) and use the shared Vitest config
  (`@torii/config/vitest`). Import `describe`, `it`, `expect` from `vitest` (no globals).
- No real network: sources use recorded fixtures in `apps/api/test/fixtures/<source>/`;
  record new fixtures with the `record-fixtures` script (T-305, local only), never by hand-editing
  real responses. Anime-Lists fixtures are synthetic (D-41).
- Unit tests for domain and use cases (fake ports); Testcontainers (T-105) only for adapters and
  HTTP; Playwright for journeys (two browser contexts = two devices, offline mode via context).
- Vitest 5 clears mocks before each test (`clearMocks` default, specs 0.1); always `await`
  assertions on promises.
- A flaky test is a bug: fix it, never retry it away.
