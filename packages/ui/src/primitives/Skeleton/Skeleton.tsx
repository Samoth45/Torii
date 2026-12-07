// Loading placeholder (specs 7.2, 7.3), from shadcn/ui restyled with the tokens: a pulsing
// `surface-2` block. Hidden from screen readers: the screen announces its loading state itself.
import type { ComponentProps } from 'react';

import { cn } from '../../lib/utils.js';

export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn('animate-pulse rounded-md bg-surface-2 motion-reduce:animate-none', className)}
      {...props}
    />
  );
}
