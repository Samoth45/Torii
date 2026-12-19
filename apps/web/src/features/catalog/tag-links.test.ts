import type { TagGroup } from '@torii/shared';
import { describe, expect, it } from 'vitest';

import { tagBadges, tagLabel } from './tag-links';

const group = (key: string, tags: string[], fr: string | null, en: string | null): TagGroup => ({
  key,
  category: 'genre',
  labelFr: fr,
  labelEn: en,
  tags,
  excludeOnly: false,
});

const DATASET: TagGroup[] = [
  group('sci-fi', ['sci-fi', 'science fiction', 'sci fi'], 'Science-fiction', 'Sci-fi'),
  group('comedy', ['comedy'], 'Comédie', 'Comedy'),
  group('mecha', ['mecha'], null, null),
];

describe('tags of a work page', () => {
  it('[CAT-06] tag link keeps the work type and the group key', () => {
    expect(tagBadges(['science fiction', 'comedy'], DATASET, 'anime', 'fr')).toEqual([
      {
        key: 'sci-fi',
        label: 'Science-fiction',
        href: '/discover?type=anime&genres=sci-fi',
      },
      { key: 'comedy', label: 'Comédie', href: '/discover?type=anime&genres=comedy' },
    ]);
    // Manga: the key is the normalised English name of the MangaDex tag, never its id.
    const manga = [group('slice of life', ['slice of life'], 'Tranche de vie', 'Slice of Life')];
    expect(tagBadges(['slice of life'], manga, 'manga', 'fr')[0]?.href).toBe(
      '/discover?type=manga&genres=slice+of+life',
    );
  });

  it('[CAT-06] one badge per group, labelled in the interface language', () => {
    const badges = tagBadges(['sci fi', 'science fiction', 'comedy'], DATASET, 'anime', 'en');
    expect(badges.map((badge) => badge.label)).toEqual(['Sci-fi', 'Comedy']);
  });

  it('[CAT-06] a tag without label or outside the list keeps its raw name', () => {
    expect(tagLabel(DATASET[2]!, 'fr')).toBe('mecha');
    // The list could not be read, or the tag is not in it: raw tag, link on the raw tag.
    expect(tagBadges(['mecha', 'space'], null, 'anime', 'fr')).toEqual([
      { key: 'mecha', label: 'mecha', href: '/discover?type=anime&genres=mecha' },
      { key: 'space', label: 'space', href: '/discover?type=anime&genres=space' },
    ]);
  });

  it('[DISC-02] exclude-only tags never show on a work page', () => {
    const loli = { ...group('loli', ['loli'], 'Loli', 'Loli'), excludeOnly: true };
    expect(tagBadges(['loli', 'comedy'], [...DATASET, loli], 'manga', 'fr')).toEqual([
      { key: 'comedy', label: 'Comédie', href: '/discover?type=manga&genres=comedy' },
    ]);
  });
});
