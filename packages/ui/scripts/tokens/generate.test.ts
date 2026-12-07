// Token pipeline (specs 7.4, D-27): tokens.json → tokens.css → Tailwind utilities.
import { readFileSync } from 'node:fs';

import { compile } from '@tailwindcss/node';
import { describe, expect, it } from 'vitest';

import type { DesignTokens } from './design-tokens.ts';
import { generateTokensCss } from './generate.ts';
import { TOKEN_PATHS } from './paths.ts';

const read = (path: string): string => readFileSync(path, 'utf8');
const tokens = JSON.parse(read(TOKEN_PATHS.tokens)) as DesignTokens;

const generated = (input: DesignTokens): string => {
  const result = generateTokensCss(input);
  if (!result.ok) throw new Error(`Unexpected collision: ${result.names.join(', ')}`);
  return result.css;
};

/** The declarations of a CSS block, by its exact selector. */
const declarations = (css: string, selector: string): string => {
  const start = css.indexOf(`${selector} {`);
  expect(start, `block ${selector}`).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf('}', start));
};

/** CSS Tailwind generates for the given classes with the design system entry point. */
const buildClasses = async (classes: readonly string[]): Promise<string> => {
  const entry = TOKEN_PATHS.globalsCss;
  const compiler = await compile(read(entry), {
    base: entry.slice(0, entry.lastIndexOf('/')),
    onDependency: () => undefined,
  });
  return compiler.build([...classes]);
};

const withColorToken = (name: string): DesignTokens => ({
  ...tokens,
  color: {
    tokens: [...tokens.color.tokens, { name, value: { dark: '#000000', light: '#ffffff' } }],
  },
});

describe('design tokens', () => {
  it('[UI-02] generated tokens match the design system file', () => {
    expect(read(TOKEN_PATHS.tokens)).toBe(read(TOKEN_PATHS.designTokens));
    expect(read(TOKEN_PATHS.tokensCss)).toBe(generated(tokens));
  });

  it('[UI-02] dark theme is the default and aliases are resolved', () => {
    const css = generated(tokens);
    const dark = declarations(css, ':root,\n[data-theme="dark"]');
    const light = declarations(css, '[data-theme="light"]');

    expect(dark).toContain('--bg: #0f0f11;');
    expect(dark).toContain('--focus-ring: #ff6a45;');
    expect(dark).toContain('--status-repeating: #4c9aff;');
    expect(light).toContain('--bg: #fafafa;');
    expect(light).toContain('--focus-ring: #c2341b;');
    expect(light).toContain('--status-repeating: #1d6fd8;');
    expect(css).not.toMatch(/\{[a-z-]+\}/);
  });

  it('[UI-02] shadcn accent stays a hover surface, the brand color is brand', () => {
    const shadcn = declarations(generated(tokens), ':root,\n[data-theme]');

    expect(shadcn).toContain('--accent: var(--surface-2);');
    expect(shadcn).toContain('--primary: var(--brand);');
    expect(shadcn).toContain('--ring: var(--focus-ring);');
    expect(shadcn).toContain('--radius: var(--radius-lg);');
    expect(shadcn).not.toContain('--border:');
  });

  it('[UI-02] token generation fails on a shadcn name collision', () => {
    expect(generateTokensCss(withColorToken('accent'))).toEqual({
      ok: false,
      error: 'shadcn_collision',
      names: ['accent'],
    });
    expect(generateTokensCss(withColorToken('ring'))).toMatchObject({ ok: false, names: ['ring'] });
    expect(generateTokensCss(withColorToken('sidebar'))).toMatchObject({ ok: false });
  });

  it('[UI-02] theme exposes token utilities and no default colors or radii', async () => {
    const css = await buildClasses([
      'bg-surface-2',
      'bg-brand',
      'text-brand-text',
      'text-status-completed',
      'text-h1',
      'text-body-strong',
      'rounded-md',
      'p-4',
      'shadow-popover',
      'bg-accent',
      'bg-zinc-900',
      'text-white',
      'rounded-xl',
      'rounded',
    ]);

    expect(css).toMatch(/\.bg-surface-2 \{\s*background-color: var\(--surface-2\);/);
    expect(css).toMatch(/\.bg-brand \{\s*background-color: var\(--brand\);/);
    expect(css).toMatch(/\.text-brand-text \{\s*color: var\(--brand-text\);/);
    expect(css).toMatch(/\.text-status-completed \{\s*color: var\(--status-completed\);/);
    expect(css).toMatch(/\.text-h1 \{\s*font-size: 28px;/);
    expect(css).toMatch(/\.text-body-strong \{\s*font-size: 14px;/);
    expect(css).toMatch(/\.rounded-md \{\s*border-radius: 6px;/);
    expect(css).toMatch(/\.p-4 \{\s*padding: var\(--space-4\);/);
    expect(css).toMatch(/\.shadow-popover \{/);
    expect(css).toMatch(/\.bg-accent \{\s*background-color: var\(--accent\);/);
    expect(css).not.toMatch(/\.bg-zinc-900|\.text-white|\.rounded-xl|\.rounded \{/);
  });
});
