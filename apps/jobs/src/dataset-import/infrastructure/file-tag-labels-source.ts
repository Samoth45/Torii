// Adapter of the TagLabelsSource port: the versioned tag labels of the repository,
// `apps/jobs/data/tag-labels.json` (T-313), read at each run. Same depth from `src/` and `dist/`.
import { readFile } from 'node:fs/promises';

import { parseTagLabels } from '../application/tag-labels.js';
import type { TagLabels } from '../application/tag-labels.js';
import type { SourceResult, TagLabelsSource } from '../application/ports.js';

export const TAG_LABELS_FILE = new URL('../../../data/tag-labels.json', import.meta.url);

export class FileTagLabelsSource implements TagLabelsSource {
  constructor(private readonly file: URL = TAG_LABELS_FILE) {}

  async read(): Promise<SourceResult<TagLabels>> {
    let json: unknown;
    try {
      json = JSON.parse(await readFile(this.file, 'utf8'));
    } catch {
      return { ok: false, error: 'DATASET_TAG_LABELS_INVALID' };
    }
    const labels = parseTagLabels(json);
    return labels === null
      ? { ok: false, error: 'DATASET_TAG_LABELS_INVALID' }
      : { ok: true, value: labels };
  }
}
