// Text input (specs 7.2), from shadcn/ui restyled with the tokens. Its accessible name comes from a
// <label> or `aria-label` given by the caller.
import type { ComponentProps } from 'react';

import { fieldBase, fieldHeight } from '../../lib/field.js';
import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';

export type InputProps = ComponentProps<'input'>;

export function Input({ className, type, ...props }: InputProps) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        fieldBase,
        fieldHeight,
        'py-1 file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-body-strong file:text-text',
        focusRing,
        className,
      )}
      {...props}
    />
  );
}
