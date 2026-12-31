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
  imageUrl?: string;                                       // manga : URL relative de la route relais signée (D-45) ; jamais l'image par défaut du socle
  format?: string;                                         // anime : type du socle en minuscules (tv, movie, ova, ona, special, unknown), T-304
  total?: number; durationSeconds?: number; year?: number; season?: string;
  mangadexId?: string;                                     // manga : pour les recos invité (4.3)
  tags: string[]; contentRating: 'safe'|'suggestive'|'erotica'; state: string; updatedAt: number;
}
type MetaKey = 'mode'|'userId'|'deviceId'|'cursor'|'lastSyncAt'|'syncState';
```
- **Types complets** : les types cités ici et en sections 4 et 5 sans définition sont définis en Zod dans `packages/shared`, avec une contrainte : **`ServerEntry` a la même forme que `LocalEntry`** (horodatages par champ `fieldUpdatedAt` et `deletedAt` compris) plus `version`, et de même pour les préférences et l'activité. Le client applique ainsi les mêmes règles de fusion aux deux.
  - **T-103** : `ServerEntry`, `LocalPreferences` et `ServerPreferences` (champs de `app.preferences`, 2.6, un horodatage par champ), `PreferenceField`, `LocalActivityDay` et `ServerActivityDay` (champs de `app.activity_days`, 2.6), `Meta`.
  - **`Meta`** : un enregistrement `{ key, value }` par clé `MetaKey`. `mode` : `guest` ou `account` (5.6, glossaire). `syncState` : `synced`, `pending`, `offline`, `error` (5.3). `userId` : uuid (2.5). `deviceId` : chaîne. `cursor` et `lastSyncAt` : entiers (ms pour `lastSyncAt`).
  - **T-304** : `WorkSummary` (ci-dessus), `AnimeDetails` (`GET /anime/:id`), `CatalogSearchQuery` et `CatalogSearchResponse` (`GET /catalog/search`), dans `packages/shared/src/schemas/catalog.ts`. Les valeurs absentes sont **omises, jamais `null`** (CAT-01 CA1). Valeurs du socle passées en minuscules : `format`, `status` (`finished`, `ongoing`, `upcoming`, `unknown`), `season` (`winter`, `spring`, `summer`, `fall` ; `UNDEFINED` est omis). `total` et `durationSeconds` sont omis s'ils valent 0.
    ```ts
    interface AnimeDetails extends WorkSummary {
      mediaType: 'anime';
      synonyms: string[]; status?: string; studios: { slug: string; name: string }[]; producers: string[];   // noms affichés (4.3, T-321)
      score?: number;                                        // score agrégé du socle
      mergedInto?: string;                                   // œuvre fusionnée seulement (4.3)
      relations: { type: null; work: WorkSummary }[];        // voir 4.3
    }
    ```
  - **T-306** : `MangaDetails` (`GET /manga/:mangadexId`), `CatalogSearchResponse` en deux blocs (remplace la forme de T-304), `MangaAuthorQuery` et `MangaAuthorResponse` (`GET /manga/authors/:mangadexAuthorId`), dans `packages/shared/src/schemas/catalog.ts`. L'identifiant d'un manga est `mangaWorkId(mangadexId)` (`packages/shared/src/manga-id.ts`, D-09). Valeurs absentes omises, jamais `null`.
    ```ts
    interface SearchBlock { results: WorkSummary[]; hasMore: boolean }
    interface CatalogSearchResponse {
      page: number;
      anime: SearchBlock | null;                             // null si type=manga
      manga: (SearchBlock & { error?: 'SOURCE_UNAVAILABLE' }) | null;   // null si type=anime (4.3)
    }
    interface MangaDetails extends WorkSummary {
      mediaType: 'manga'; mangadexId: string;
      descriptions: Record<string, string>;                  // par code de langue MangaDex
      status?: 'ongoing'|'completed'|'hiatus'|'cancelled';
      demographic?: 'shounen'|'shoujo'|'seinen'|'josei'; originalLanguage?: string;
      largeImageUrl?: string;                                // route relais 512 px (D-45), imageUrl en 256 px
      authors: { id: string; name: string }[]; artists: { id: string; name: string }[];   // id MangaDex (CAT-05)
      rating?: number;                                       // note bayésienne MangaDex, 2 décimales
      officialLinks: { key: string; url: string; domain: string }[];   // DISPO-03
      attribution: 'mangadex';                               // LEG-04
    }
    interface MangaAuthorResponse {
      author: { id: string; name: string };
      results: (WorkSummary & { roles: ('author'|'artist')[] })[]; page: number; hasMore: boolean;
    }
    ```
    `WorkSummary` d'un manga : `tags` = noms anglais des tags MangaDex, normalisés comme le filtre `genres`. `total` = nombre de chapitres d'une œuvre `completed` seulement (4.3).
  - **Reportés** (aucun champ n'est écrit dans les specs) : `LocalImport` et `ImportItem` à **T-606** (assistant d'import, reprise après fermeture).
  - Les schémas échouent avec le **code d'erreur** de 4.2 comme message (`SCORE_OUT_OF_RANGE`, `STATUS_INVALID`…) : client et serveur rapportent le même code, sans texte (NFR-I18N-04). Le commentaire se compte en caractères Unicode, comme `char_length` en base.
- JSON et TypeScript en `camelCase` ; base en `snake_case` (conversion dans les adapters Drizzle).
- **Invité** : aucune opération en file ; `fieldUpdatedAt` et `deletedAt` sont tout de même tenus, pour la fusion à la connexion. Les suppressions d'invité suivent D-05 localement.
- **Compte** : chaque écriture modifie `entries` **et** ajoute une opération dans `operations`, dans la **même transaction Dexie**.
- **Journal local** : `deriveActivity` n'est appelé que pour les écritures d'origine `user` (D-25) ; un import MAL ou JSON n'en crée pas (le JSON apporte sa propre activité).
- **Compactage de la file** : avant un push, les opérations non envoyées sur le même `(workId, field)` **et de même origine** sont fusionnées (on garde la dernière).
- **Déconnexion / suppression de compte** : `db.delete()` puis recréation vide (NFR-SEC-04).
