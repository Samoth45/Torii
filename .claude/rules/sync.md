---
paths:
  - "apps/api/src/sync/**"
  - "apps/web/src/sync/**"
  - "apps/web/src/local/**"
  - "packages/domain/src/sync/**"
---

Invariants (specs/tech/05-sync-protocol.md, ADR-010, ADR-011):

- Local write and queued operation happen in one Dexie transaction.
- Server keeps `min(clientTime, serverNow)`; apply a field only if strictly newer; ties keep the stored value.
- Push runs under a per-user advisory lock; `devices.last_op_number` makes it idempotent;
  an unexpected error rolls back the whole batch.
- Cross-field rules are checked on the merged state.
- Deletion is field by field (D-05): it resets only the fields older than the deletion and sets
  `deleted_at`; an entry is deleted when no field is newer than `deleted_at` (`isDeleted`).
  The result must not depend on arrival order.
- Every operation carries `origin` (`user`, `import`, `migration`); only `user` operations derive
  activity (D-25). Guest history and JSON imports transfer activity with `activity.merge`.
- Batches: at most 200 operations and about 200 KB; on `413 BATCH_TOO_LARGE`, split in two and retry (D-36).
- Pull pages by per-user `version`; never split a version across pages; `410` when the cursor
  predates purged tombstones. Pull is never rate limited.
- Merge logic lives in `packages/domain` and is shared; never reimplement it in an app.
