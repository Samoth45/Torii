// Class name helper of shadcn/ui: joins conditional classes, the last conflicting utility wins.
// tailwind-merge only knows Tailwind's default scale: it would read `text-body` as a color and drop
// it next to `text-text`. It learns the design system's typography styles and shadow (D-51).
import { clsx } from 'clsx';
import type { ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/** Typography styles of the design system (`type.groups[].styles` of tokens.json). */
export const typographyStyles = [
  'display',
  'h1',
  'h2',
  'h3',
  'body-lg',
  'body',
  'body-strong',
  'small',
  'caption',
  'overline',
] as const;

/** Shadows of the design system (`shadow` of tokens.json, without the prefix). */
export const shadows = ['popover'] as const;

const twMerge = extendTailwindMerge({
  extend: { theme: { text: [...typographyStyles], shadow: [...shadows] } },
});

export const cn = (...inputs: ClassValue[]): string => twMerge(clsx(inputs));
