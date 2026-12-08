// URL → `source:value` (specs 2.4, V-01 § 5): anchored patterns that cover the 10 providers of the
// dataset. An URL that matches none is counted by the import, never ignored silently (6.5).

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
