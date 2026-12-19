// French labels of the MangaDex tags (T-313, specs 2.4): `catalog/data/mangadex-tag-labels.json`, keyed by
// the English name in the form of `normalizeTag`. Imported, so the build carries it into `dist`.
// The English label and the category come from MangaDex at run time. A file of the wrong shape
// stops the API at start rather than serve half-labelled menus.
import { normalizeTag } from '@torii/shared';
import { z } from 'zod';

import labelsFile from '../data/mangadex-tag-labels.json' with { type: 'json' };

export interface MangaTagLabel {
  readonly labelFr: string;
  /** Offered only in the « Exclure » menu, ignored in `genres`, absent from pages (4.3). */
  readonly excludeOnly: boolean;
}

const fileSchema = z.object({
  version: z.string().min(1),
  tags: z.array(
    z.object({
      tag: z
        .string()
        .min(1)
        .refine((value) => value === normalizeTag(value)),
      label_fr: z.string().refine((value) => value.trim() !== ''),
      exclude_only: z.boolean().optional(),
    }),
  ),
});

const parsed = fileSchema.parse(labelsFile);

export const MANGADEX_TAG_LABELS: ReadonlyMap<string, MangaTagLabel> = new Map(
  parsed.tags.map((entry) => [
    entry.tag,
    { labelFr: entry.label_fr, excludeOnly: entry.exclude_only ?? false },
  ]),
);

/** Whether a MangaDex tag key is kept for exclusions only (`loli`, `shota`). */
export const isMangaExcludeOnly = (key: string): boolean =>
  MANGADEX_TAG_LABELS.get(key)?.excludeOnly ?? false;
