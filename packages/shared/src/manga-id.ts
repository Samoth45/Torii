// Identifier of a manga work (D-09): UUID v5 of its MangaDex id in a fixed namespace, so that the
// browser can add a manga to a list offline and the server finds the same `works.id` (specs 2.4).
import { v5 } from 'uuid';

/** Fixed namespace of D-09. Never change it: every stored manga `works.id` derives from it. */
export const MANGA_WORK_ID_NAMESPACE = '41fda896-b25b-4e40-bc6d-4c6e216414a9';

/** `works.id` of a manga, from its MangaDex id (case ignored). */
export const mangaWorkId = (mangadexId: string): string =>
  v5(mangadexId.toLowerCase(), MANGA_WORK_ID_NAMESPACE);
