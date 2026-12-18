import { describe, expect, it } from 'vitest';

import { collapseItems } from './show-more.js';

const items = ['a', 'b', 'c', 'd', 'e', 'f'];

describe('collapseItems', () => {
  it('[UI-12] collapses lists over the limit', () => {
    expect(collapseItems(items, 3, false)).toEqual({
      visible: ['a', 'b', 'c'],
      hiddenCount: 3,
      collapsible: true,
    });
  });

  it('[UI-12] shows everything when only one item would be hidden', () => {
    expect(collapseItems(items, 5, false)).toEqual({
      visible: items,
      hiddenCount: 0,
      collapsible: false,
    });
    expect(collapseItems(items, 6, false).collapsible).toBe(false);
    expect(collapseItems([], 3, false).visible).toEqual([]);
  });

  it('[UI-12] expanded shows all items', () => {
    expect(collapseItems(items, 3, true)).toEqual({
      visible: items,
      hiddenCount: 3,
      collapsible: true,
    });
  });

  it('[UI-12] no limit shows all items without collapsing', () => {
    expect(collapseItems(items, undefined, false)).toEqual({
      visible: items,
      hiddenCount: 0,
      collapsible: false,
    });
  });
});
