// Multi-line text field (specs 7.2), from shadcn/ui restyled with the tokens: grows with its
// content (`field-sizing-content`), 64 px minimum.
import type { ComponentProps } from 'react';

import { fieldBase } from '../../lib/field.js';
import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';

export type TextareaProps = ComponentProps<'textarea'>;

export function Textarea({ className, ...props }: TextareaProps) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(fieldBase, 'field-sizing-content min-h-16 py-2', focusRing, className)}
      {...props}
    />
  );
}
