// MangaSource that knows no work (SRC-04): `disabledSource` applied to the manga port.
import type { MangaSource } from '../../application/ports/manga-source.js';
import { disabledSource } from '../disabled-source.js';

export const disabledMangaSource = (): MangaSource =>
  disabledSource<MangaSource>({
    search: { total: 0, items: [] },
    findById: null,
    findByIds: [],
    findAuthor: null,
    ratings: new Map<string, number>(),
    tags: [],
  });
