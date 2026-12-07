// Badge (specs 7.2), from shadcn/ui restyled with the tokens: `caption` text, `radius-sm`.
// `default` is the brand accent on `brand-soft`, `secondary` a neutral `surface-2`, `outline` a
// border only, `destructive` the `danger` text. Not interactive; the status badge is StatusBadge.
import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';

import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';

export const badgeVariants = cva(
  [
    'inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-sm border border-transparent px-2 py-0.5 text-caption whitespace-nowrap',
    '[&>svg]:pointer-events-none [&>svg]:size-3',
    focusRing,
  ],
  {
    variants: {
      variant: {
        default: 'bg-brand-soft text-brand-text',
        secondary: 'bg-surface-2 text-text',
        outline: 'border-border-strong text-text-muted',
        destructive: 'border-danger text-danger',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export type BadgeProps = ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & { readonly asChild?: boolean };

export function Badge({ className, variant = 'default', asChild = false, ...props }: BadgeProps) {
  const Comp = asChild ? Slot.Root : 'span';
  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}
