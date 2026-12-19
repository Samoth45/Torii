import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { parseTagLabels } from './tag-labels.js';

const LIST_FILE = new URL('../../../data/tag-labels.json', import.meta.url);

const group = (key: string, patch: Record<string, unknown> = {}) => ({
  key,
  category: 'genre',
  label_fr: `${key} (fr)`,
  label_en: `${key} (en)`,
  ...patch,
});

const list = (patch: Record<string, unknown> = {}) => ({
  version: '1',
  date: '2026-12-19',
  groups: [group('sci-fi'), group('comedy')],
  tags: [
    { tag: 'sci-fi', work_count: 10, group: 'sci-fi' },
    { tag: 'science fiction', work_count: 8, group: 'sci-fi' },
    { tag: 'comedy', work_count: 12, group: 'comedy' },
    { tag: 'present', work_count: 9, hidden: true },
  ],
  ...patch,
});

describe('versioned tag labels', () => {
  it('[CAT-06] tags have French and English labels', async () => {
    const parsed = parseTagLabels(JSON.parse(await readFile(LIST_FILE, 'utf8')));
    expect(parsed?.version).toBe('1');
    // 300 tags carried by 1 % of the active works of release 2026-50 (specs 2.4).
    expect(parsed?.tags).toHaveLength(300);
    expect(parsed?.tags.filter((tag) => tag.hidden)).toHaveLength(32);
    expect(parsed?.groups).toHaveLength(218);
    expect(parsed?.groups.filter((g) => g.category === 'genre')).toHaveLength(22);
    for (const g of parsed?.groups ?? []) {
      expect(g.labelFr.trim()).not.toBe('');
      expect(g.labelEn.trim()).not.toBe('');
    }
    const sciFi = parsed?.groups.find((g) => g.key === 'sci-fi');
    expect(sciFi).toMatchObject({ category: 'genre', labelFr: 'Science-fiction' });
    expect(parsed?.tags.filter((tag) => tag.group === 'sci-fi').map((tag) => tag.tag)).toEqual([
      'sci-fi',
      'science fiction',
      'sci fi',
      'science-fiction',
    ]);
  });

  it('[CAT-06] a valid list is read with its groups and hidden tags', () => {
    expect(parseTagLabels(list())).toEqual({
      version: '1',
      groups: [
        {
          key: 'sci-fi',
          category: 'genre',
          labelFr: 'sci-fi (fr)',
          labelEn: 'sci-fi (en)',
          excludeOnly: false,
        },
        {
          key: 'comedy',
          category: 'genre',
          labelFr: 'comedy (fr)',
          labelEn: 'comedy (en)',
          excludeOnly: false,
        },
      ],
      tags: [
        { tag: 'sci-fi', group: 'sci-fi', hidden: false },
        { tag: 'science fiction', group: 'sci-fi', hidden: false },
        { tag: 'comedy', group: 'comedy', hidden: false },
        { tag: 'present', group: null, hidden: true },
      ],
    });
  });

  it('[CAT-06] tag list loading fails on a tag without group, an unknown group or an unused group', () => {
    const tags = list().tags;
    const invalid = [
      // A tag with neither a group nor `hidden`.
      list({ tags: [...tags, { tag: 'magic', work_count: 5 }] }),
      // A tag with both.
      list({ tags: [...tags, { tag: 'magic', group: 'comedy', hidden: true }] }),
      // A group that does not exist.
      list({ tags: [...tags, { tag: 'magic', group: 'magic' }] }),
      // A group no tag uses.
      list({ groups: [...list().groups, group('horror')] }),
    ];
    for (const value of invalid) expect(parseTagLabels(value)).toBeNull();
  });

  it('[CAT-06] a list of the wrong shape or with a duplicate is rejected', () => {
    const invalid = [
      null,
      {},
      list({ version: '' }),
      list({ tags: [...list().tags, { tag: 'comedy', group: 'comedy' }] }),
      list({ groups: [...list().groups, group('comedy')] }),
      list({ groups: [group('sci-fi', { category: 'mood' }), group('comedy')] }),
      list({ groups: [group('sci-fi', { label_fr: ' ' }), group('comedy')] }),
      // Tags and keys are stored normalized, as the dataset and the search use them.
      list({ tags: [...list().tags, { tag: 'Magic', hidden: true }] }),
      list({ groups: [group('Sci-Fi'), group('comedy')] }),
    ];
    for (const value of invalid) expect(parseTagLabels(value)).toBeNull();
  });
});
