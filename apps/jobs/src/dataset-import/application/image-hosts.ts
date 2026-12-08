// Image hosts of the dataset allowed by the CSP `img-src` (specs 7.6, V-01 § 6). An image on another
// host is blocked by the browser: the import counts those hosts without failing (6.5).
export const CSP_IMAGE_HOSTS: ReadonlySet<string> = new Set([
  'cdn.myanimelist.net',
  'cdn.anime-planet.com',
  'cdn.anisearch.com',
  'media.kitsu.app',
  's4.anilist.co',
  'cdn.animenewsnetwork.com',
  'cdn.anidb.net',
  'simkl.in',
  'u.livechart.me',
]);

/** Default images of the dataset, replaced by our own visual in the front (7.6). */
export const DATASET_PLACEHOLDER_IMAGES: ReadonlySet<string> = new Set([
  'https://raw.githubusercontent.com/cedya77/anime-offline-database/main/pics/no_pic.png',
  'https://raw.githubusercontent.com/cedya77/anime-offline-database/main/pics/no_pic_thumbnail.png',
]);

/** Host of an image URL that the CSP does not allow, or null. */
export const unknownImageHost = (url: string): string | null => {
  if (DATASET_PLACEHOLDER_IMAGES.has(url)) return null;
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return url;
  }
  return CSP_IMAGE_HOSTS.has(host) ? null : host;
};
