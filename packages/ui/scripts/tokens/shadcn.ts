// shadcn/ui variables and their design tokens (specs 7.4, D-27).

/** shadcn variable → design token it reads (specs 7.4, « Correspondance shadcn → tokens »). */
export const SHADCN_MAPPING: Readonly<Record<string, string>> = {
  background: 'bg',
  foreground: 'text',
  card: 'surface-1',
  'card-foreground': 'text',
  popover: 'surface-3',
  'popover-foreground': 'text',
  primary: 'brand',
  'primary-foreground': 'on-brand',
  secondary: 'surface-2',
  'secondary-foreground': 'text',
  muted: 'surface-2',
  'muted-foreground': 'text-muted',
  accent: 'surface-2',
  'accent-foreground': 'text',
  destructive: 'danger',
  border: 'border',
  input: 'border-strong',
  ring: 'focus-ring',
  radius: 'radius-lg',
};

/** Every CSS variable of the shadcn/ui theme, mapped or not (collision check). */
export const SHADCN_VARIABLES: readonly string[] = [
  ...Object.keys(SHADCN_MAPPING),
  'destructive-foreground',
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
  'sidebar',
  'sidebar-foreground',
  'sidebar-primary',
  'sidebar-primary-foreground',
  'sidebar-accent',
  'sidebar-accent-foreground',
  'sidebar-border',
  'sidebar-ring',
];

/**
 * Tokens named like a shadcn variable that the mapping does not set to that same token
 * (`accent`, `ring`…). `border` is allowed: shadcn's `--border` is the `border` token.
 */
export const shadcnCollisions = (tokenNames: readonly string[]): string[] =>
  tokenNames.filter((name) => SHADCN_VARIABLES.includes(name) && SHADCN_MAPPING[name] !== name);
