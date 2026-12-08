// Design system reference in Storybook (specs 7.4, 7.5): color tokens and type scale, in the theme
// of the page. Presentational: token names and translated labels come in as props.
import { cn } from '../lib/utils.js';

/** Type styles of the design system, as full class names so that Tailwind generates them. */
export const TYPE_STYLE_CLASSES = {
  display: 'text-display',
  h1: 'text-h1',
  h2: 'text-h2',
  h3: 'text-h3',
  'body-lg': 'text-body-lg',
  body: 'text-body',
  'body-strong': 'text-body-strong',
  small: 'text-small',
  caption: 'text-caption',
  overline: 'text-overline',
} as const;

export type TypeStyleName = keyof typeof TYPE_STYLE_CLASSES;

export type TokenPaletteProps = {
  /** Color token names (`bg`, `brand`, `status-current`…), shown as swatches. */
  readonly colors: readonly string[];
  readonly typeStyles: readonly TypeStyleName[];
  /** Translated section titles and the sample text of the type scale. */
  readonly labels: {
    readonly colors: string;
    readonly typography: string;
    readonly sample: string;
  };
};

export const TokenPalette = ({ colors, typeStyles, labels }: TokenPaletteProps) => (
  <div className="flex flex-col gap-8 bg-bg p-4 text-text">
    <section aria-labelledby="token-palette-colors" className="flex flex-col gap-4">
      <h2 id="token-palette-colors" className="text-h2">
        {labels.colors}
      </h2>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {colors.map((name) => (
          <li key={name} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-8 shrink-0 rounded-md border border-border-strong"
              style={{ background: `var(--${name})` }}
            />
            <code className="text-caption">{name}</code>
          </li>
        ))}
      </ul>
    </section>
    <section aria-labelledby="token-palette-typography" className="flex flex-col gap-4">
      <h2 id="token-palette-typography" className="text-h2">
        {labels.typography}
      </h2>
      <ul className="flex flex-col gap-3">
        {typeStyles.map((name) => (
          <li key={name} className="flex flex-col gap-1">
            <code className="text-caption text-text-muted">{name}</code>
            <span className={cn(TYPE_STYLE_CLASSES[name])}>{labels.sample}</span>
          </li>
        ))}
      </ul>
    </section>
  </div>
);
