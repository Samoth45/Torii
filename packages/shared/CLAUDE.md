# packages/shared — schemas, types, error codes

- Zod schemas are the single source of truth for API inputs/outputs, Dexie records and the export format.
- Error codes (`src/errors.ts`, T-103) are append-only: never rename, reuse or delete a code, never
  edit a line of `STABLE_CODES` in `errors.test.ts`. Add its FR and EN translation (`errors.<CODE>`
  in `apps/web/messages/`, created by T-111) in the same PR.
- Schemas fail with the error code of specs 4.2 as their message (`SCORE_OUT_OF_RANGE`), never text.
- Export format changes bump the format version and add a converter (ADR-021); keep the
  round-trip test green.
- JSON uses camelCase; database snake_case conversion happens in adapters, not here.
