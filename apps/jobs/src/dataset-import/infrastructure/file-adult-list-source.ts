// Adapter of the AdultListSource port: the versioned list of the repository,
// `apps/jobs/data/adult-tags.json` (D-39), read at each run. Same depth from `src/` and `dist/`.
import { readFile } from 'node:fs/promises';

import { parseAdultList } from '../application/adult-list.js';
import type { AdultList } from '../application/adult-list.js';
import type { AdultListSource, SourceResult } from '../application/ports.js';

export const ADULT_LIST_FILE = new URL('../../../data/adult-tags.json', import.meta.url);

export class FileAdultListSource implements AdultListSource {
  constructor(private readonly file: URL = ADULT_LIST_FILE) {}

  async read(): Promise<SourceResult<AdultList>> {
    let json: unknown;
    try {
      json = JSON.parse(await readFile(this.file, 'utf8'));
    } catch {
      return { ok: false, error: 'DATASET_ADULT_LIST_INVALID' };
    }
    const list = parseAdultList(json);
    return list === null
      ? { ok: false, error: 'DATASET_ADULT_LIST_INVALID' }
      : { ok: true, value: list };
  }
}
