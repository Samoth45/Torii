> Copie de « specs-techniques, section 3 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 3. Stockage local (Dexie)

### 3.1 Schéma
```ts
// apps/web/src/local/db.ts
export class LocalDb extends Dexie {
  entries!: Table<LocalEntry, string>;               // clé : workId
  works!: Table<WorkSummary, string>;                // résumés pour afficher listes et stats hors ligne
  preferences!: Table<LocalPreferences, 'me'>;
  activityDays!: Table<LocalActivityDay, [string, string]>;
  operations!: Table<Operation, number>;             // file à pousser (mode compte uniquement)
  meta!: Table<Meta, MetaKey>;
  imports!: Table<LocalImport, string>;
  importItems!: Table<ImportItem, [string, number]>;

  constructor() {
    super('torii');
    this.version(1).stores({
      entries:      '&workId, status, mediaType, updatedAt, isFavorite',
      works:        '&id, mediaType, updatedAt',
      preferences:  '&key',
      activityDays: '&[workId+day], day, workId',
      operations:   '++number, workId',
      meta:         '&key',
      imports:      '&id, state',
      importItems:  '&[importId+rank], importId, state',
    });
  }
}
```

### 3.2 Types principaux (`packages/shared`)
```ts
type EntryField = 'status'|'progress'|'score'|'startedOn'|'finishedOn'|'repeatCount'|'isFavorite'|'comment';
type Status = 'current'|'completed'|'paused'|'dropped'|'planning'|'repeating';
type OperationOrigin = 'user'|'import'|'migration';   // D-25

interface LocalEntry {
  workId: string; mediaType: string;
  status: Status; progress: number; score: number | null;
  startedOn: string | null; finishedOn: string | null;   // 'YYYY-MM-DD'
  repeatCount: number; isFavorite: boolean; comment: string | null;
  fieldUpdatedAt: Record<EntryField, number>;              // horodatage (ms) de dernière modification par champ
  deletedAt: number | null;                                // D-05 ; entrée masquée si isDeleted()
  updatedAt: number;
}
interface WorkSummary {
  id: string; mediaType: string; defaultTitle: string; titles?: { fr?: string; en?: string };
  imageUrl?: string;                                       // manga : URL relative de la route relais signée (D-45)
  total?: number; durationSeconds?: number; year?: number; season?: string;
  mangadexId?: string;                                     // manga : pour les recos invité (4.3)
  tags: string[]; contentRating: 'safe'|'suggestive'|'erotica'; state: string; updatedAt: number;
}
type MetaKey = 'mode'|'userId'|'deviceId'|'cursor'|'lastSyncAt'|'syncState';
```
- **Types complets** : les types cités ici et en sections 4 et 5 sans définition (`LocalPreferences`, `LocalActivityDay`, `Meta`, `LocalImport`, `ImportItem`, `ServerEntry`, `ServerPreferences`, `ServerActivityDay`, `PreferenceField`, `AnimeDetails`, `MangaDetails`) sont définis en Zod par **T-103**, avec une contrainte : **`ServerEntry` a la même forme que `LocalEntry`** (horodatages par champ `fieldUpdatedAt` et `deletedAt` compris) plus `version`, et de même pour les préférences et l'activité. Le client applique ainsi les mêmes règles de fusion aux deux.
- JSON et TypeScript en `camelCase` ; base en `snake_case` (conversion dans les adapters Drizzle).
- **Invité** : aucune opération en file ; `fieldUpdatedAt` et `deletedAt` sont tout de même tenus, pour la fusion à la connexion. Les suppressions d'invité suivent D-05 localement.
- **Compte** : chaque écriture modifie `entries` **et** ajoute une opération dans `operations`, dans la **même transaction Dexie**.
- **Journal local** : `deriveActivity` n'est appelé que pour les écritures d'origine `user` (D-25) ; un import MAL ou JSON n'en crée pas (le JSON apporte sa propre activité).
- **Compactage de la file** : avant un push, les opérations non envoyées sur le même `(workId, field)` **et de même origine** sont fusionnées (on garde la dernière).
- **Déconnexion / suppression de compte** : `db.delete()` puis recréation vide (NFR-SEC-04).
