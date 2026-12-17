// GET /manga/:mangadexId (specs 4.3, CAT-02, DISPO-03, T-306): the work read from MangaDex
// (cache, ADR-015), our decisions on it, and the refresh of its snapshot when a list references
// it (SRC-03). Reading a manga never creates a snapshot: the first reference does (T-506).
import { err, mangaWorkId, ok } from '@torii/shared';
import type { MangaDetails, MangaDetailsQuery as MangaDetailsOptions, Result } from '@torii/shared';

import type { MangaLookup } from '../../sources/index.js';
import { toMangaDetails, toMangaSnapshot } from './manga-summary.js';
import type { MangaWorks } from './manga-works.sql.js';

export class MangaDetailsQuery {
  constructor(
    private readonly lookup: MangaLookup,
    private readonly works: MangaWorks,
    private readonly now: () => number = Date.now,
  ) {}

  async execute(
    mangadexId: string,
    options: MangaDetailsOptions,
  ): Promise<Result<MangaDetails, 'WORK_NOT_FOUND' | 'SOURCE_UNAVAILABLE'>> {
    const id = mangadexId.toLowerCase();
    const row = (await this.works.rowsOf([mangaWorkId(id)])).get(mangaWorkId(id));
    // An excluded work is unknown (4.3), whatever the source says.
    if (row?.state === 'excluded') return err('WORK_NOT_FOUND');
    const found = await this.lookup.details(id, { allowErotica: options.erotica });
    if ('error' in found) return err(found.error);
    // Unknown, pornographic, or erotica without erotica=1 (SRC-05, DISC-07).
    if (found.value === null) return err('WORK_NOT_FOUND');
    await this.works.refreshSnapshot(toMangaSnapshot(found.value));
    return ok(toMangaDetails(found.value, row, this.now()));
  }
}
