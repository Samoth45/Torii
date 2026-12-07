// Torii logo (design/components/Logo): a vermilion disc (`brand`) with a torii cut out of it, and
// the word « Torii » in Inter 600. The torii is a transparent cut-out (SVG mask), so the symbol sits
// on every surface in both themes. `lockup` (symbol + word, desktop top bar) or `mark` (symbol only,
// mobile top bar). The symbol is decorative: the word, or the caller's `aria-label`, names it.
import { useId } from 'react';
import type { ComponentProps } from 'react';

import { cn } from '../../lib/utils.js';

/** The brand name: the same in every language, never translated. */
export const BRAND_NAME = 'Torii';

export type LogoVariant = 'lockup' | 'mark';

export type LogoProps = Omit<ComponentProps<'span'>, 'children'> & {
  readonly variant?: LogoVariant;
};

/** The symbol, 24 px (1.5 × the 16 px word of the lockup). */
export function LogoMark({ className }: { readonly className?: string }) {
  // One mask per instance: several logos may share a page.
  const mask = `torii-cut-${useId()}`;
  return (
    <svg
      viewBox="28 28 104 104"
      aria-hidden
      focusable="false"
      className={cn('size-6 shrink-0', className)}
    >
      <defs>
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="160" height="160">
          <rect width="160" height="160" fill="#fff" />
          <g fill="#000">
            <path d="M42.88 51.28 Q80 57.68 117.12 51.28 L115.84 58.96 Q80 64.08 44.16 58.96 Z" />
            <rect x="78.08" y="60" width="3.84" height="12" />
            <rect x="53.12" y="71.76" width="53.76" height="5.12" />
            <path d="M62.08 58.96 L67.2 58.96 L65.92 112.72 L59.52 112.72 Z" />
            <path d="M92.8 58.96 L97.92 58.96 L100.48 112.72 L94.08 112.72 Z" />
          </g>
        </mask>
      </defs>
      <circle cx="80" cy="80" r="52" className="fill-brand" mask={`url(#${mask})`} />
    </svg>
  );
}

export function Logo({ variant = 'lockup', className, ...props }: LogoProps) {
  return (
    <span
      data-slot="logo"
      data-variant={variant}
      className={cn(
        'inline-flex items-center gap-2 text-h3 tracking-tight whitespace-nowrap text-text',
        className,
      )}
      {...props}
    >
      <LogoMark />
      {variant === 'lockup' ? BRAND_NAME : null}
    </span>
  );
}
