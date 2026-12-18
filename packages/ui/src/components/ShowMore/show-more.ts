// Rule of long lists (UI-12): over its limit, a list shows its first items and a « Voir plus »
// button. A list only one item over its limit is shown whole (CA2): never « Voir plus (1) ».
// Pure, tested in Node.

export type CollapsedItems<T> = {
  /** The items to render: the first `limit` ones when collapsed, all of them otherwise. */
  readonly visible: readonly T[];
  /** Items behind « Voir plus » (0 when the list does not collapse). */
  readonly hiddenCount: number;
  /** Whether the list gets a « Voir plus » / « Voir moins » button. */
  readonly collapsible: boolean;
};

export function collapseItems<T>(
  items: readonly T[],
  limit: number | undefined,
  expanded: boolean,
): CollapsedItems<T> {
  if (limit === undefined || items.length <= limit + 1) {
    return { visible: items, hiddenCount: 0, collapsible: false };
  }
  const hiddenCount = items.length - limit;
  return { visible: expanded ? items : items.slice(0, limit), hiddenCount, collapsible: true };
}
