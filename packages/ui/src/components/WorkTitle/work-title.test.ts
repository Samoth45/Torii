import { describe, expect, it } from 'vitest';

import { resolveWorkTitle } from './work-title.js';

describe('resolveWorkTitle', () => {
  it('[LANG-02] English title is shown when no French title exists', () => {
    const titles = { defaultTitle: 'Shingeki no Kyojin', englishTitle: 'Attack on Titan' };
    expect(resolveWorkTitle(titles, 'fr')).toEqual({
      main: 'Attack on Titan',
      secondary: 'Shingeki no Kyojin',
    });
  });

  it('[LANG-02] French interface prefers the French title', () => {
    const titles = {
      defaultTitle: 'Shingeki no Kyojin',
      englishTitle: 'Attack on Titan',
      frenchTitle: "L'Attaque des Titans",
    };
    expect(resolveWorkTitle(titles, 'fr')).toEqual({
      main: "L'Attaque des Titans",
      secondary: 'Shingeki no Kyojin',
    });
  });

  it('[LANG-02] English interface ignores the French title', () => {
    const titles = {
      defaultTitle: 'Shingeki no Kyojin',
      englishTitle: null,
      frenchTitle: "L'Attaque des Titans",
    };
    expect(resolveWorkTitle(titles, 'en')).toEqual({
      main: 'Shingeki no Kyojin',
      secondary: null,
    });
    expect(resolveWorkTitle({ ...titles, englishTitle: 'Attack on Titan' }, 'en')).toEqual({
      main: 'Attack on Titan',
      secondary: 'Shingeki no Kyojin',
    });
  });

  it('[LANG-02] default title is hidden when identical', () => {
    const titles = { defaultTitle: 'Death Note', englishTitle: 'Death Note' };
    expect(resolveWorkTitle(titles, 'fr')).toEqual({ main: 'Death Note', secondary: null });
    expect(resolveWorkTitle(titles, 'en')).toEqual({ main: 'Death Note', secondary: null });
  });

  it('[LANG-02] default title is shown alone when no localized title is known', () => {
    // Work never opened, or enrichment source unavailable (CA3): no error, default title alone.
    expect(resolveWorkTitle({ defaultTitle: 'Berserk' }, 'fr')).toEqual({
      main: 'Berserk',
      secondary: null,
    });
    // Empty strings count as unknown.
    expect(
      resolveWorkTitle({ defaultTitle: 'Berserk', frenchTitle: ' ', englishTitle: '' }, 'fr'),
    ).toEqual({ main: 'Berserk', secondary: null });
  });
});
