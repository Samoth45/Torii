// The versioned tag labels `apps/jobs/data/tag-labels.json` (T-313, specs 2.4): the only source of
// the category, labels, group and hidden flag of the dataset tags. Every raw tag of the list has a
// group or is hidden; categories and labels belong to the groups. A list that breaks a rule is
// rejected as a whole: the import fails rather than load half a classification. Other keys of the
// file (date, release, threshold, work counts) document it and are ignored here.
import { normalizeTag } from '@torii/shared';
import { z } from 'zod';

export type TagCategory = 'genre' | 'theme' | 'demographic' | 'format' | 'other';

export interface TagGroup {
  /** English key, aligned on the MangaDex tag name of the same meaning (`sci-fi`). */
  readonly key: string;
  readonly category: TagCategory;
  readonly labelFr: string;
  readonly labelEn: string;
  /** Offered only as an exclusion, ignored in `genres` (specs 4.3). */
  readonly excludeOnly: boolean;
}

export interface TagEntry {
  /** Raw tag of the dataset, lower case like the dataset. */
  readonly tag: string;
  /** Key of its group; null for a hidden tag. */
  readonly group: string | null;
  /** Structure tag: left out of `GET /tags` and of work pages. */
  readonly hidden: boolean;
}

export interface TagLabels {
  readonly version: string;
  readonly groups: readonly TagGroup[];
  readonly tags: readonly TagEntry[];
}

/** A tag or a key as stored: the form `normalizeTag` gives (lower case, single spaces). */
const normalized = z
  .string()
  .min(1)
  .refine((value) => value === normalizeTag(value));
const label = z.string().refine((value) => value.trim() !== '');

const tagLabelsSchema = z.object({
  version: z.string().min(1),
  groups: z.array(
    z.object({
      key: normalized,
      category: z.enum(['genre', 'theme', 'demographic', 'format', 'other']),
      label_fr: label,
      label_en: label,
      exclude_only: z.boolean().optional(),
    }),
  ),
  tags: z.array(
    z.object({
      tag: normalized,
      group: normalized.optional(),
      hidden: z.literal(true).optional(),
    }),
  ),
});

const unique = (values: readonly string[]): boolean => new Set(values).size === values.length;

/** The list from the parsed JSON file, or null when it breaks a rule of specs 2.4 and 6.5. */
export const parseTagLabels = (json: unknown): TagLabels | null => {
  const parsed = tagLabelsSchema.safeParse(json);
  if (!parsed.success) return null;
  const { version } = parsed.data;
  const groups = parsed.data.groups.map((g) => ({
    key: g.key,
    category: g.category,
    labelFr: g.label_fr,
    labelEn: g.label_en,
    excludeOnly: g.exclude_only ?? false,
  }));
  const keys = new Set(groups.map((g) => g.key));
  if (keys.size !== groups.length || !unique(parsed.data.tags.map((t) => t.tag))) return null;

  const tags: TagEntry[] = [];
  for (const entry of parsed.data.tags) {
    // Exactly one of a group or `hidden`.
    if ((entry.group === undefined) === (entry.hidden === undefined)) return null;
    if (entry.group !== undefined && !keys.has(entry.group)) return null;
    tags.push({ tag: entry.tag, group: entry.group ?? null, hidden: entry.hidden ?? false });
  }
  const used = new Set(tags.map((t) => t.group));
  if (groups.some((g) => !used.has(g.key))) return null;
  return { version, groups, tags };
};
