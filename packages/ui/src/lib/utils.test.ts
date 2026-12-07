import { describe, expect, it } from 'vitest';

import { cn, shadows, typographyStyles } from './utils.js';

describe('cn', () => {
  it('[D-51] keeps a typography token next to a text color', () => {
    expect(cn('text-body-strong', 'text-text')).toBe('text-body-strong text-text');
    expect(cn('text-small text-text-muted', 'text-on-brand')).toBe('text-small text-on-brand');
  });

  it('[D-51] a later typography token or shadow replaces the earlier one', () => {
    expect(cn('text-body', 'text-small')).toBe('text-small');
    expect(cn('shadow-popover', 'shadow-none')).toBe('shadow-none');
  });
});

describe('design system classes known to cn', () => {
  it('[D-51] match the typography styles and shadows of tokens.json', async () => {
    const { default: tokens } = (await import('../../tokens/tokens.json')) as {
      default: {
        type: { groups: { styles: { name: string }[] }[] };
        shadow: { tokens: { name: string }[] };
      };
    };
    const styles = tokens.type.groups.flatMap((group) => group.styles.map((style) => style.name));
    expect([...typographyStyles].sort()).toEqual(styles.sort());
    expect([...shadows]).toEqual(
      tokens.shadow.tokens.map((token) => token.name.replace(/^shadow-/, '')),
    );
  });
});
