// Facts about the anime dataset (cedya77) shared by the import (apps/jobs) and the API.

/**
 * URL → `source:value` (specs 2.4, V-01 § 5): anchored patterns that cover the 10 providers of the
 * dataset. The import resolves `sources`, the API resolves `relatedAnime` (T-304) with them.
 */
export const DATASET_URL_PATTERNS = [
  ['mal', /^https:\/\/myanimelist\.net\/anime\/(\d+)$/],
  ['anilist', /^https:\/\/anilist\.co\/anime\/(\d+)$/],
  ['anidb', /^https:\/\/anidb\.net\/anime\/(\d+)$/],
  ['kitsu', /^https:\/\/kitsu\.app\/anime\/(\d+)$/],
  ['anime_planet', /^https:\/\/anime-planet\.com\/anime\/([a-z0-9-]+)$/],
  ['anisearch', /^https:\/\/anisearch\.com\/anime\/(\d+)$/],
  ['livechart', /^https:\/\/livechart\.me\/anime\/(\d+)$/],
  ['simkl', /^https:\/\/simkl\.com\/anime\/(\d+)$/],
  ['ann', /^https:\/\/animenewsnetwork\.com\/encyclopedia\/anime\.php\?id=(\d+)$/],
  ['animecountdown', /^https:\/\/animecountdown\.com\/(\d+)$/],
] as const;

export type DatasetSourceName = (typeof DATASET_URL_PATTERNS)[number][0];

/** `source:value` (e.g. `mal:5114`), or null when no pattern matches. */
export const toSourceId = (url: string): string | null => {
  for (const [source, pattern] of DATASET_URL_PATTERNS) {
    const value = pattern.exec(url)?.[1];
    if (value !== undefined) return `${source}:${value}`;
  }
  return null;
};

/** Default images of the dataset, replaced by our own visual in the front (7.6): never sent. */
export const DATASET_PLACEHOLDER_IMAGES: ReadonlySet<string> = new Set([
  'https://raw.githubusercontent.com/cedya77/anime-offline-database/main/pics/no_pic.png',
  'https://raw.githubusercontent.com/cedya77/anime-offline-database/main/pics/no_pic_thumbnail.png',
]);
