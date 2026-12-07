// Contrast of the declared text pairs (NFR-A11Y-02, design README « Accessibilité »).
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { TEXT_CONTRAST_MIN, TEXT_CONTRAST_PAIRS, contrastRatio } from './contrast.ts';
import { THEMES, resolveColors } from './design-tokens.ts';
import type { DesignTokens } from './design-tokens.ts';
import { TOKEN_PATHS } from './paths.ts';

const tokens = JSON.parse(readFileSync(TOKEN_PATHS.tokens, 'utf8')) as DesignTokens;

describe('token contrast', () => {
  it('[NFR-A11Y-02] contrast ratio follows the WCAG formula', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
    // Value given by the design system for white on brand (« 4,7:1 »).
    expect(contrastRatio('#ffffff', '#d63a1f')).toBeCloseTo(4.68, 2);
  });

  it('[NFR-A11Y-02] text tokens meet 4.5:1 contrast in both themes', () => {
    const failures = THEMES.flatMap((theme) => {
      const colors = resolveColors(tokens, theme);
      const color = (name: string): string => {
        const value = colors.get(name);
        if (value === undefined) throw new Error(`Unknown token ${name}`);
        return value;
      };
      return TEXT_CONTRAST_PAIRS.map(({ text, background }) => ({
        pair: `${theme}: ${text} on ${background}`,
        ratio: contrastRatio(color(text), color(background)),
      })).filter(({ ratio }) => ratio < TEXT_CONTRAST_MIN);
    });

    expect(TEXT_CONTRAST_PAIRS.length).toBeGreaterThan(0);
    expect(failures).toEqual([]);
  });
});
