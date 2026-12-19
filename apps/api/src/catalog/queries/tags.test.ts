// GET /tags, MangaDex part (T-313, specs 2.4 and 4.3): categories from the MangaDex groups, French
// labels from the versioned file, exclude-only tags (loli, shota) kept out of `genres` and pages.
import { catalogSearchQuerySchema } from '@torii/shared';
import { describe, expect, it } from 'vitest';

import type { MangaTag } from '../../sources/index.js';
import { MANGADEX_TAG_LABELS } from './mangadex-tag-labels.js';
import { mangaQueryOf } from './search-manga.query.js';
import { mangaTagGroups } from './tags.query.js';

const tag = (name: string, group: string): MangaTag => ({ id: `id-${name}`, name, group });

describe('MangaDex tags', () => {
  it('[CAT-06] mangadex tag groups map to categories', () => {
    const groups = mangaTagGroups(
      [
        tag('Award Winning', 'format'),
        tag('Gore', 'content'),
        tag('Sci-Fi', 'genre'),
        tag('School Life', 'theme'),
        tag('Action', 'genre'),
      ],
      () => {},
    );
    // Genres, formats, themes, others, then by key.
    expect(groups).toEqual([
      {
        key: 'action',
        category: 'genre',
        labelFr: 'Action',
        labelEn: 'Action',
        tags: ['action'],
        excludeOnly: false,
      },
      {
        key: 'sci-fi',
        category: 'genre',
        labelFr: 'Science-fiction',
        labelEn: 'Sci-Fi',
        tags: ['sci-fi'],
        excludeOnly: false,
      },
      {
        key: 'award winning',
        category: 'format',
        labelFr: 'Primé',
        labelEn: 'Award Winning',
        tags: ['award winning'],
        excludeOnly: false,
      },
      {
        key: 'school life',
        category: 'theme',
        labelFr: 'Vie scolaire',
        labelEn: 'School Life',
        tags: ['school life'],
        excludeOnly: false,
      },
      {
        key: 'gore',
        category: 'other',
        labelFr: 'Gore',
        labelEn: 'Gore',
        tags: ['gore'],
        excludeOnly: false,
      },
    ]);
  });

  it('[CAT-06] mangadex tag missing from the label file falls back to English', () => {
    const missing: string[] = [];
    const groups = mangaTagGroups([tag('Space  Opera', 'theme')], (key) => missing.push(key));
    expect(groups).toEqual([
      {
        key: 'space opera',
        category: 'theme',
        labelFr: 'Space  Opera',
        labelEn: 'Space  Opera',
        tags: ['space opera'],
        excludeOnly: false,
      },
    ]);
    expect(missing).toEqual(['space opera']);
  });

  it('[CAT-06] the label file gives a French label to the 77 MangaDex tags', () => {
    expect(MANGADEX_TAG_LABELS.size).toBe(77);
    expect(MANGADEX_TAG_LABELS.get('long strip')).toEqual({
      labelFr: 'Défilement vertical (webtoon)',
      excludeOnly: false,
    });
  });

  it('[DISC-02] exclude-only tags are offered and applied only as exclusions', () => {
    const [loli] = mangaTagGroups([tag('Loli', 'theme')], () => {});
    expect(loli).toMatchObject({ key: 'loli', excludeOnly: true });

    const tagIds = new Map([
      ['loli', 'id-loli'],
      ['shota', 'id-shota'],
      ['action', 'id-action'],
    ]);
    // In `genres` (an URL edited by hand) it is ignored, not an empty block.
    const included = mangaQueryOf(
      catalogSearchQuerySchema.parse({ genres: ['loli', 'action'] }),
      tagIds,
    );
    expect(included?.includedTags).toEqual(['id-action']);
    const excluded = mangaQueryOf(
      catalogSearchQuerySchema.parse({ exclude: ['loli', 'shota'] }),
      tagIds,
    );
    expect(excluded?.excludedTags).toEqual(['id-loli', 'id-shota']);
  });
});
