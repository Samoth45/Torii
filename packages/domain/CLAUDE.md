# packages/domain — pure business logic

Runs in the browser and on the server. Pure TypeScript: no I/O, no clock, no randomness,
no framework. Time and ids are passed in as arguments.

- Imports: `packages/shared` only.
- Return `Result` for business failures; never throw for expected cases.
- Every exported function has unit tests covering the requirement IDs it implements,
  including edge cases listed in specs (e.g. specs/tech/05-sync-protocol.md §5.7).
- Merge, field-by-field deletion (`isDeleted`), validation, activity derivation, recommendation
  scoring and export conversions live here; never duplicate them in apps.
- Since T-312: `season.ts` (`seasonAt`, `previousSeason`, `nextSeason`), calendar quarters in UTC.
