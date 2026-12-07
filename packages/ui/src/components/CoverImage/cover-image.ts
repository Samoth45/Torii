// Which cover URL to load (CAT-03 CA2, specs 7.6). Pure, tested in Node.

/**
 * Default pictures of the dataset (specs 7.6): it never has an empty `picture` and points to one
 * of these instead. The front shows its own neutral fallback for them.
 */
export const PLACEHOLDER_COVER_URLS = [
  'https://raw.githubusercontent.com/cedya77/anime-offline-database/main/pics/no_pic.png',
  'https://raw.githubusercontent.com/cedya77/anime-offline-database/main/pics/no_pic_thumbnail.png',
  'https://cdn.anime-planet.com/images/anime/default/default-anime-fall.png',
  'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/default.jpg',
] as const;

const placeholders: ReadonlySet<string> = new Set(PLACEHOLDER_COVER_URLS);

/** The URL to load, or null when the neutral fallback must be shown instead. */
export function coverSource(url: string | null | undefined): string | null {
  const trimmed = url?.trim();
  if (!trimmed || placeholders.has(trimmed)) return null;
  return trimmed;
}
