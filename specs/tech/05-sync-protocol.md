> Copie de « specs-techniques, section 5 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 5. Protocole de synchronisation

### 5.1 Types
```ts
type Operation =
  | { number: number; id: string; type: 'entry.set';      origin: OperationOrigin; workId: string; field: EntryField; value: unknown; clientTime: number; day: string }
  | { number: number; id: string; type: 'entry.delete';   origin: OperationOrigin; workId: string; clientTime: number }
  | { number: number; id: string; type: 'preference.set'; origin: OperationOrigin; field: PreferenceField; value: unknown; clientTime: number }
  | { number: number; id: string; type: 'activity.merge'; workId: string; day: string; units: number; completed: boolean; finalStatus: Status | null };

interface PushRequest  { deviceId: string; operations: Operation[] }   // triées par number croissant
interface PushResponse {
  lastProcessed: number;
  results: { number: number; outcome: 'applied'|'stale'|'rejected'|'retry'; code?: ErrorCode; serverValue?: unknown }[];
}
interface PullResponse {
  entries: (ServerEntry | { workId: string; deleted: true; version: number })[];
  preferences: ServerPreferences | null;
  activityDays: ServerActivityDay[];
  cursor: number;          // max(version) de la page
  hasMore: boolean;
}
```
- `number` : croissant **par appareil** (auto-incrément Dexie) ; `id` : UUID v7 (traces).
- `day` : date **locale** au moment de l'action (journal d'activité).
- `origin` (D-25) : `user` pour une action dans l'interface ; `import` pour les entrées créées par un import MAL ou JSON ou par l'onboarding (D-34) ; `migration` pour la conversion des données d'invité à la connexion. `activity.merge` n'a pas d'origine : c'est toujours un transfert d'historique existant.

### 5.2 Push — serveur (`ApplyBatchCommand`)
1. Limitation de débit, taille du lot, schéma Zod.
2. **Transaction** + `pg_advisory_xact_lock(hashtextextended(user_id::text, 0))` (D-06, D-07).
3. Upsert du `device` (appartenant à l'utilisateur, sinon `403 FORBIDDEN`) ; opérations `number ≤ last_op_number` → ignorées sans effet (SYNC-03 CA2).
4. Pour chaque opération, dans l'ordre, via le **domaine pur** (`packages/domain`) :
   - **horodatage retenu** `at` = `min(clientTime, serverNow)` (SYNC-06) ;
   - `entry.set` :
     1. l'œuvre existe et n'est pas exclue ; pour un manga inconnu (UUID v5), le serveur interroge MangaDex (cache) et crée `works` + `manga_snapshots`. Source en panne → `retry` + **arrêt du traitement du lot** ;
     2. lecture de l'entrée (ou entrée par défaut, horodatages à `EPOCH`, `deleted_at` nul) ;
     3. `mergeField(entry, field, value, at)` : `at <= entry[field_at]` → `stale` ; sinon état candidat (le champ prend `value` et `at`). Si l'entrée était supprimée, elle redevient visible puisque `at > deleted_at` (D-05) ;
     4. `validateEntry(candidate, work)` → `rejected` + code + `serverValue` si invalide (SYNC-05) ;
     5. écriture avec `version = ++sync_version` ; si l'origine est `user` et que `progress` ou `status` change, `deriveActivity(before, after, day)` met à jour `activity_days` (D-16, D-25).
   - `entry.delete` (D-05) : entrée absente du serveur → `stale`, sans écriture. Sinon, pour **chaque champ** dont `field_at <= at`, valeur par défaut et `field_at = at` ; `deleted_at = max(deleted_at, at)` ; nouvelle version si au moins un champ ou `deleted_at` a changé, sinon `stale`. Les champs plus récents que `at` sont conservés : l'entrée reste visible s'il y en a.
   - `preference.set` : même règle que `entry.set`, sur `preferences`.
   - `activity.merge` : l'œuvre doit exister (manga inconnu : même référencement que pour `entry.set`, avec `retry` si MangaDex est en panne ; œuvre introuvable ou exclue → `rejected WORK_NOT_FOUND`). Puis `units = max`, `completed = OU`, `final_status` entrant si non nul ; nouvelle version.
   - **Aucune erreur attendue ne lève d'exception** : chaque cas prévisible (œuvre absente, contrainte métier) est détecté avant l'écriture et renvoyé comme `rejected` ou `stale`. Une exception est donc un vrai bug ; sinon le client renverrait indéfiniment le même lot.
5. `devices.last_op_number` = dernière opération traitée ; `last_seen_at = now()`.
6. Commit. Une **exception inattendue** annule tout le lot (le client renverra le même lot).
7. Cache des recos de l'utilisateur invalidé si au moins une opération est `applied` : la clé contient `users.sync_version` (6.4), donc l'invalidation ne demande aucune commande Redis (D-44).

### 5.3 Push — client
- Déclencheurs : 1 s après la dernière écriture (anti-rebond), retour du réseau, avant un pull, à la déconnexion.
- Lots de 200 opérations et environ 200 Ko max, dans l'ordre (D-36) ; un seul onglet synchronise (**Web Locks API**, verrou `sync`).
- Réponse : `applied` / `stale` → retirée de la file ; `rejected` → retirée, le champ local reprend `serverValue`, message traduit si l'action venait de l'utilisateur ; `retry` et non traitées → restent, backoff exponentiel (2 s → 5 min).
- HTTP : 401 → écran de reconnexion **sans vider la file** ; 413 → le lot est coupé en deux et renvoyé ; 429 → `Retry-After` ; 5xx / réseau → backoff. Indicateur (SYNC-02 CA2) : `synced`, `pending`, `offline`, `error`.

### 5.4 Pull
- Serveur (`PullQuery`, SQL direct) : `cursor > 0` et `< tombstones_purged_through` → `410`. Sinon lignes de `list_entries`, `preferences`, `activity_days` de l'utilisateur avec `version > cursor`, par version croissante, jusqu'à `limit` (en complétant une même version). Une entrée pour laquelle `isDeleted` est vrai est renvoyée sous la forme `{ workId, deleted: true, version }`.
- Client, en transaction Dexie : entrée supprimée → suppression locale sauf opérations en attente ; entrée → état serveur puis **réapplication des opérations en attente** (rebase) ; activité et préférences → remplacement sauf opérations en attente. Œuvres manquantes → `POST /works/summaries`. Boucle tant que `hasMore` ; `meta.cursor` mis à jour à chaque page.

### 5.5 Resynchronisation complète
Sur `410`, corruption détectée ou première connexion d'un appareil : garder `operations`, vider `entries`, `activityDays`, `preferences`, pull depuis `cursor = 0`, réappliquer les opérations en attente.
- **Limite connue** : une opération très ancienne (antérieure à une suppression dont le marqueur a été purgé après 90 jours) peut, si elle est poussée après la purge, recréer l'entrée avec ses seuls champs. Cas rare (appareil hors ligne plus de 90 jours avec des modifications en attente) ; accepté et documenté.

### 5.6 Connexion, inscription, déconnexion
- **Connexion** (`/auth/done`) : nouveau `deviceId` ; données d'invité **converties en opérations d'origine `migration`** (`entry.set` par champ dont `fieldUpdatedAt > 0`, `entry.delete` si `deletedAt` est posé, `preference.set` par préférence modifiée) et **`activity.merge`** par jour d'activité locale ; push par lots, resync complète, `meta.mode = 'account'` (ACC-04, ACC-05). Même code pour l'inscription et la connexion. Aucune activité n'est déduite des opérations `migration` (D-25).
- **Déconnexion** (SYNC-07) : fenêtre de chargement → push jusqu'à file vide → `POST /auth/logout` → `db.delete()`. Échec : D-15.
- **Suppression de compte** : export proposé → `DELETE /me` → `db.delete()`.

### 5.7 Tests attendus
Unitaires (domaine) : fusion par champ, plafonnement, égalité, **suppression champ par champ et convergence quel que soit l'ordre d'arrivée** (suppression puis modification, et l'inverse, donnent le même état, y compris à la même milliseconde), résurrection, règles inter-champs sur l'état fusionné, dérivation d'activité **limitée à l'origine `user`**, compactage. Intégration (Testcontainers) : idempotence, lot annulé sur exception, suppression d'une entrée absente et `activity.merge` sur une œuvre inconnue sans exception, `413` puis lot coupé, isolation RLS, curseur sans trou sous écritures concurrentes, `410` après purge, **import MAL et connexion sans activité ajoutée**. Bout en bout (Playwright) : deux contextes = deux appareils, hors ligne, deux onglets, déconnexion bloquante et forcée.
