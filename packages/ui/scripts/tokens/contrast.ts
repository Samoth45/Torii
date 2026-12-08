// Text contrast of the design tokens (NFR-A11Y-02, WCAG 2.2 AA: 4.5:1 for text).

/** Minimum contrast ratio for normal text (WCAG 2.2, 1.4.3). */
export const TEXT_CONTRAST_MIN = 4.5;

export type ContrastPair = { readonly text: string; readonly background: string };

const pairs = (texts: readonly string[], backgrounds: readonly string[]): ContrastPair[] =>
  texts.flatMap((text) => backgrounds.map((background) => ({ text, background })));

/**
 * Text / background pairs the design system declares (design README, « Couleurs : règles » and
 * components). Status colors are dots next to a label in `text`, not text: they are not listed.
 */
export const TEXT_CONTRAST_PAIRS: readonly ContrastPair[] = [
  // Every text token on the page and on cards (README: « Tous ≥ 4,5:1 sur bg et surface-1 »).
  ...pairs(['text', 'text-muted', 'text-subtle', 'brand-text', 'danger'], ['bg', 'surface-1']),
  // Main and secondary text on hovered rows, inputs, badges, menus and the side panel.
  ...pairs(['text', 'text-muted'], ['surface-2', 'surface-3']),
  // Primary buttons (README: « texte on-brand, 4,7:1 »), at rest and hovered.
  ...pairs(['on-brand'], ['brand', 'brand-hover']),
];

const channel = (hex: string, index: number): number => {
  const value = Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

/** Relative luminance of an opaque `#rrggbb` color (WCAG 2.2 definition). */
const luminance = (hex: string): number => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) {
    throw new Error(`Contrast needs an opaque #rrggbb color, got ${hex}`);
  }
  return 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);
};

/** WCAG contrast ratio between two opaque colors, from 1 to 21. */
export const contrastRatio = (first: string, second: string): number => {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [
    number,
    number,
  ];
  return (light + 0.05) / (dark + 0.05);
};
