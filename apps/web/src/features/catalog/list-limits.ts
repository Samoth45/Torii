// Limits of the long lists of the work pages (UI-12, T-316): items shown before « Voir plus ».
// A list only one item over its limit is shown whole (`collapseItems` of `@torii/ui`).
export const LIST_LIMITS = {
  /** Genres and tags. */
  tags: 12,
  /** Per group: characters, staff. */
  people: 6,
  /** Related works. */
  relations: 6,
  /** Names of studios or producers in the facts, followed by « +N ». */
  names: 3,
  /** Works of one format on the season page: one page of the search (T-312). */
  seasonWorks: 24,
} as const;
