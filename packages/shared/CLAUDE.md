# packages/shared — schemas, types, error codes

- Zod schemas are the single source of truth for API inputs/outputs, Dexie records and the export format.
- Error codes (`src/errors.ts`, T-103) are append-only: never rename, reuse or delete a code; add
  its FR and EN translation in `apps/web/messages/` in the same PR.
- Export format changes bump the format version and add a converter (ADR-021); keep the
  round-trip test green.
- JSON uses camelCase; database snake_case conversion happens in adapters, not here.
