// Displayed name of a studio or producer (CAT-05, specs 4.3, T-321). The dataset writes names in
// lower case: `catalog/data/company-names.json` holds the spellings the rule below gets wrong
// (MAPPA, ufotable…), keyed by the normalized name (`app.normalize`). Display only: URLs, search
// and the `studio` filter keep the normalized name, the dataset is never modified (ADR-016).
// A file of the wrong shape stops the API at start.
import { z } from 'zod';

import namesFile from '../data/company-names.json' with { type: 'json' };

const fileSchema = z.object({
  version: z.string().min(1),
  names: z.array(z.object({ key: z.string().min(1), name: z.string().min(1) })),
});

export const COMPANY_NAMES: ReadonlyMap<string, string> = new Map(
  fileSchema.parse(namesFile).names.map(({ key, name }) => [key, name]),
);

/** Capital at the start and after a space, a hyphen or a dot, never after an apostrophe. */
const capitalize = (name: string): string =>
  name.replace(/(^|[\s\-.])(\p{L})/gu, (_match, before: string, letter: string) => {
    return before + letter.toUpperCase();
  });

/** `raw`: the name in the dataset. `key`: the same name through `app.normalize`. */
export const companyDisplayName = (raw: string, key: string): string =>
  COMPANY_NAMES.get(key) ?? capitalize(raw);
