// Button of the design system (design/components/Button, specs 7.2), from shadcn/ui restyled with
// the tokens: principal (`default`), secondaire (`secondary`), discret (`ghost`), danger
// (`destructive`). 36 px, or 28 px (`sm`), with a 40 px hit area on mobile (`touch-target`).
import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';

import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';

export const buttonVariants = cva(
  [
    'relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border border-transparent text-body-strong whitespace-nowrap transition-colors touch-target',
    'disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
    // While loading, the spinner replaces the caller's icon (design system).
    'data-loading:[&>svg:not([data-slot=spinner])]:hidden',
    focusRing,
  ],
  {
    variants: {
      variant: {
        default: 'bg-brand text-on-brand hover:bg-brand-hover',
        secondary: 'border-border-strong bg-surface-1 text-text hover:bg-surface-2',
        ghost: 'bg-transparent text-text-muted hover:bg-surface-2 hover:text-text',
        destructive: 'border-danger bg-transparent text-danger hover:bg-surface-2',
      },
      size: {
        default: 'h-9 px-4',
        sm: 'h-7 px-3 text-small',
        icon: 'size-9',
        'icon-sm': 'size-7',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    /** Renders the child element (a link) with the button styles. */
    readonly asChild?: boolean;
    /** Shows a spinner in place of the icon and disables the button. */
    readonly loading?: boolean;
  };

export function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-loading={loading ? '' : undefined}
      aria-busy={loading || undefined}
      disabled={disabled === true || loading}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {loading && !asChild ? (
        <>
          <Loader2 data-slot="spinner" aria-hidden className="animate-spin" />
          {children}
        </>
      ) : (
        children
      )}
    </Comp>
  );
}
