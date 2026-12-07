// Shape of `packages/ui/tokens/tokens.json`, the exact copy of the design system export (specs 7.4).

export type ThemeId = 'dark' | 'light';

/** A themed value, or an alias to another token of the same group (`{brand-text}`). */
export type ThemedValue = Readonly<Record<ThemeId, string>>;

export type ThemedToken = { readonly name: string; readonly value: ThemedValue };
export type StaticToken = { readonly name: string; readonly value: string };

export type TypeStyle = {
  readonly name: string;
  readonly fontSize: string;
  readonly lineHeight: string;
  readonly fontWeight: number;
  readonly letterSpacing?: string;
};

export type DesignTokens = {
  readonly color: { readonly tokens: readonly ThemedToken[] };
  readonly type: {
    readonly families: Readonly<Record<string, string>>;
    readonly groups: readonly { readonly styles: readonly TypeStyle[] }[];
  };
  readonly spacing: { readonly tokens: readonly StaticToken[] };
  readonly radius: { readonly tokens: readonly StaticToken[] };
  readonly shadow: { readonly tokens: readonly ThemedToken[] };
  readonly layout: { readonly tokens: readonly StaticToken[] };
};

/** Dark is the default theme, whatever the system preference (design README, « Thèmes »). */
export const THEMES: readonly ThemeId[] = ['dark', 'light'];

const ALIAS = /^\{([a-z0-9-]+)\}$/;

/**
 * Color values of one theme, aliases resolved (`focus-ring: {brand-text}` → `#ff6a45`).
 * An unknown or circular alias is a broken design system file: it throws.
 */
export const resolveColors = (tokens: DesignTokens, theme: ThemeId): Map<string, string> => {
  const raw = new Map(tokens.color.tokens.map((token) => [token.name, token.value[theme]]));
  const resolve = (name: string, seen: readonly string[]): string => {
    const value = raw.get(name);
    if (value === undefined) {
      throw new Error(`Unknown color token alias {${name}} (${seen.join(' → ')})`);
    }
    const alias = ALIAS.exec(value)?.[1];
    if (alias === undefined) return value;
    if (seen.includes(alias)) {
      throw new Error(`Circular color token alias: ${[...seen, alias].join(' → ')}`);
    }
    return resolve(alias, [...seen, alias]);
  };
  return new Map([...raw.keys()].map((name) => [name, resolve(name, [name])]));
};
