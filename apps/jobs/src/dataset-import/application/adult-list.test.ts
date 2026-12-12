import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { parseAdultList } from './adult-list.js';

const LIST_FILE = new URL('../../../data/adult-tags.json', import.meta.url);

const list = (patch: Record<string, unknown> = {}) => ({
  version: '1',
  tags: [{ source: 'anime_dataset', tag: 'hentai', classification: 'pornographic', note: '' }],
  work_overrides: [
    { source: 'mal', value: '1', classification: null, rule: 'M', note: 'Not marked.' },
  ],
  ...patch,
});

describe('versioned adult list', () => {
  it('[SRC-05] the list of the repository excludes hentai and marks erotica', async () => {
    const parsed = parseAdultList(JSON.parse(await readFile(LIST_FILE, 'utf8')));
    expect(parsed?.version).toBe('1');
    expect(parsed?.tags).toEqual([
      { tag: 'hentai', classification: 'pornographic' },
      { tag: 'erotica', classification: 'erotica' },
    ]);
    // 37 per-work corrections drawn from MAL (V-02 § 3: R3, R4 and M).
    expect(parsed?.overrides).toHaveLength(37);
    expect(new Set(parsed?.overrides.map((override) => override.source))).toEqual(new Set(['mal']));
  });

  it('[D-39] a list of the wrong shape or with a duplicate is rejected', () => {
    expect(parseAdultList(list())).toEqual({
      version: '1',
      tags: [{ tag: 'hentai', classification: 'pornographic' }],
      overrides: [
        { source: 'mal', value: '1', classification: null, rule: 'M', note: 'Not marked.' },
      ],
    });
    const invalid = [
      null,
      list({ version: '' }),
      list({ tags: [{ source: 'mangadex', tag: 'x', classification: 'erotica' }] }),
      list({ tags: [{ source: 'anime_dataset', tag: 'x', classification: 'suggestive' }] }),
      list({ work_overrides: [{ source: 'tmdb', value: '1', classification: null, rule: 'M' }] }),
      list({
        tags: [
          { source: 'anime_dataset', tag: 'hentai', classification: 'pornographic' },
          { source: 'anime_dataset', tag: 'hentai', classification: 'erotica' },
        ],
      }),
      list({
        work_overrides: [
          { source: 'mal', value: '1', classification: null, rule: 'M', note: '' },
          { source: 'mal', value: '1', classification: 'erotica', rule: 'R3', note: '' },
        ],
      }),
    ];
    for (const value of invalid) expect(parseAdultList(value), JSON.stringify(value)).toBeNull();
  });
});
