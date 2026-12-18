// Shared data of the work stories (WorkTitle, CoverImage, WorkCard, WorkRow, WorkGrid). Same texts
// as apps/web/messages (`status.anime.*`, `status.manga.*`). Not built (tsconfig.build.json).
import type { StatusLabels } from './StatusBadge/StatusBadge.js';

export const frStatusLabels: StatusLabels = {
  anime: {
    current: 'En cours',
    completed: 'Terminé',
    paused: 'En pause',
    dropped: 'Abandonné',
    planning: 'Prévu',
    repeating: 'En revisionnage',
  },
  manga: {
    current: 'En cours',
    completed: 'Terminé',
    paused: 'En pause',
    dropped: 'Abandonné',
    planning: 'Prévu',
    repeating: 'En relecture',
  },
};

/** A made-up cover (no network in story tests): a 2:3 SVG with a letter. */
export const fakeCover = (letter: string, hue: number): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><rect width="200" height="300" fill="hsl(${String(hue)} 45% 40%)"/><text x="100" y="175" font-family="sans-serif" font-size="96" font-weight="700" text-anchor="middle" fill="white">${letter}</text></svg>`,
  )}`;

/** A made-up TMDB backdrop (16:9 SVG, no network in story tests). */
export const fakeBanner = (hue: number): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="hsl(${String(hue)} 50% 35%)"/><stop offset="1" stop-color="hsl(${String(hue + 60)} 50% 25%)"/></linearGradient></defs><rect width="1280" height="720" fill="url(#g)"/></svg>`,
  )}`;

/** An image that fails to load (invalid data). */
export const brokenCover = 'data:image/png;base64,AAAA';

export const titans = {
  defaultTitle: 'Shingeki no Kyojin',
  englishTitle: 'Attack on Titan',
  frenchTitle: "L'Attaque des Titans",
} as const;

export const kaguya = {
  defaultTitle: 'Kaguya-sama wa Kokurasetai: Ultra Romantic',
  englishTitle: 'Kaguya-sama: Love Is War – Ultra Romantic, saison 3 et quelques mots de plus',
} as const;

export const deathNote = { defaultTitle: 'Death Note', englishTitle: 'Death Note' } as const;

export const frieren = {
  defaultTitle: 'Sousou no Frieren',
  englishTitle: "Frieren: Beyond Journey's End",
  frenchTitle: 'Frieren',
} as const;

export const berserk = { defaultTitle: 'Berserk' } as const;
