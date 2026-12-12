// The versioned adult list `apps/jobs/data/adult-tags.json` (D-39, V-02 § 7): the only source of
// the adult classification of the dataset. Tags classify every work carrying them; per-work
// overrides (`work_overrides`, rules R3 to R5 and M of V-02) are MAL decisions frozen in the list,
// so the import never calls MAL. Other keys of the file (notes, reviewed tags, counts) are ignored.
import { z } from 'zod';

export type AdultClassification = 'erotica' | 'pornographic';

export interface AdultTag {
  readonly tag: string;
  readonly classification: AdultClassification;
}

export interface AdultOverride {
  /** Same vocabulary as `external_ids.source`; `mal` at the MVP. */
  readonly source: string;
  readonly value: string;
  /** Null: not marked, whatever the tags say. */
  readonly classification: AdultClassification | null;
  /** Rule of V-02 behind it: R3, R4, R5 or M. */
  readonly rule: string;
  readonly note: string;
}

export interface AdultList {
  readonly version: string;
  readonly tags: readonly AdultTag[];
  readonly overrides: readonly AdultOverride[];
}

const classification = z.enum(['erotica', 'pornographic']);

const adultListSchema = z.object({
  version: z.string().min(1),
  tags: z.array(
    z.object({
      // MangaDex has no adult tag: its classification is `contentRating` (2.4, V-02 § 5).
      source: z.literal('anime_dataset'),
      tag: z.string().min(1),
      classification,
    }),
  ),
  work_overrides: z.array(
    z.object({
      source: z.enum([
        'mal',
        'anilist',
        'anidb',
        'kitsu',
        'anime_planet',
        'anisearch',
        'livechart',
        'simkl',
        'ann',
        'animecountdown',
      ]),
      value: z.string().min(1),
      classification: classification.nullable(),
      rule: z.string().min(1),
      note: z.string(),
    }),
  ),
});

/** The list from the parsed JSON file, or null when it does not have the expected shape. */
export const parseAdultList = (json: unknown): AdultList | null => {
  const parsed = adultListSchema.safeParse(json);
  if (!parsed.success) return null;
  const tags = parsed.data.tags.map(({ tag, classification: value }) => ({
    tag,
    classification: value,
  }));
  const overrides = parsed.data.work_overrides;
  // A tag or a work listed twice is a mistake of the list, not something to settle silently.
  if (new Set(tags.map((tag) => tag.tag)).size !== tags.length) return null;
  if (new Set(overrides.map((o) => `${o.source}:${o.value}`)).size !== overrides.length)
    return null;
  return { version: parsed.data.version, tags, overrides };
};
